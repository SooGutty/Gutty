import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ env = process.env, send = fetch } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', express.json({ limit: '16kb' }));

  app.post('/api/contact', async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Please complete the contact form.' });
    }

    const { name, email, company, message, website } = body;
    if (
      typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100 ||
      /[\r\n]/.test(name) ||
      typeof email !== 'string' || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof company !== 'string' || company.length > 100 || /[\r\n]/.test(company) ||
      typeof message !== 'string' || message.trim().length < 10 || message.trim().length > 5000 ||
      typeof website !== 'string' || website !== ''
    ) {
      return res.status(400).json({ error: 'Please check your details and try again.' });
    }

    if (!env.POSTMARK_SERVER_TOKEN || !env.POSTMARK_FROM_EMAIL) {
      console.error('Contact form is unavailable: Postmark settings are missing.');
      return res.status(503).json({ error: 'The contact form is unavailable. Please email us instead.' });
    }

    try {
      const response = await send('https://api.postmarkapp.com/email', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Postmark-Server-Token': env.POSTMARK_SERVER_TOKEN,
        },
        body: JSON.stringify({
          From: env.POSTMARK_FROM_EMAIL,
          To: env.CONTACT_TO_EMAIL || 'joshua@gutty.ca',
          ReplyTo: email,
          Subject: 'New Gutty website inquiry',
          TextBody: `Name: ${name.trim()}\nEmail: ${email}\nCompany: ${company.trim() || 'Not provided'}\n\nMessage:\n${message.trim()}`,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        console.error(`Postmark rejected a contact submission (HTTP ${response.status}).`);
        return res.status(502).json({ error: 'We could not send your message. Please email us instead.' });
      }
      const result = await response.json();
      if (result.ErrorCode !== 0) {
        console.error('Postmark returned an unsuccessful contact submission.');
        return res.status(502).json({ error: 'We could not send your message. Please email us instead.' });
      }
      return res.status(200).json({ message: 'Your message has been sent.' });
    } catch (error) {
      console.error('Contact submission failed:', error.message);
      return res.status(502).json({ error: 'We could not send your message. Please email us instead.' });
    }
  });

  app.use('/api', (error, req, res, next) => {
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Your message is too long.' });
    }
    if (error instanceof SyntaxError && 'body' in error) {
      return res.status(400).json({ error: 'The request could not be understood.' });
    }
    console.error('Contact API error:', error.message);
    return res.status(500).json({ error: 'Something went wrong. Please email us instead.' });
  });

  app.use(express.static(path.join(root, 'dist')));
  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  createApp().listen(port, () => console.log(`Gutty is listening on port ${port}`));
}
