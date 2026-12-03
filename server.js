import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { configuredStore, createIngestionLimit, metrics, validRange } from './server/analytics.js';
import { createAdminVerifier } from './server/admin-auth.js';

const root = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ env = process.env, send = fetch, store = configuredStore(env), verifyAdmin = createAdminVerifier(env), ingestionLimit = createIngestionLimit() } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', express.json({ limit: '16kb' }));

  app.post('/api/analytics', async (req, res) => {
    if (!store) return res.status(503).json({ error: 'Analytics collection is unavailable.' });
    if (!req.body || Object.keys(req.body).length !== 1 || !metrics.includes(req.body.event)) {
      return res.status(400).json({ error: 'Invalid analytics event.' });
    }
    if (!ingestionLimit.acquire()) return res.status(429).json({ error: 'Analytics rate limit reached.' });
    try {
      await store.increment(req.body.event);
      return res.status(204).end();
    } catch (error) {
      console.error('Analytics storage write failed:', error.message);
      return res.status(503).json({ error: 'Analytics collection is unavailable.' });
    } finally {
      ingestionLimit.release();
    }
  });

  app.get('/api/admin/analytics', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const auth = await verifyAdmin(req.get('x-ms-token-aad-id-token'));
    if (auth !== 'authorized') {
      if (auth === 'misconfigured') {
        return res.status(503).json({ error: 'Admin authentication is not configured. Check the App Service admin settings.' });
      }
      if (auth === 'wrong-user' || auth === 'wrong-tenant') {
        console.error('Admin authorization failed: the signed-in user or tenant does not match the configured administrator.');
        return res.status(403).json({ error: 'This Microsoft account is not authorized. Check the configured administrator user and tenant, or sign out and use the authorized work account.' });
      }
      if (auth === 'invalid-token' || (auth === 'missing-token' && req.get('x-ms-client-principal'))) {
        if (auth === 'missing-token') console.error('Admin authentication failed: signed-in request has no ID token. Check the App Service token store.');
        return res.status(401).json({ error: 'Microsoft sign-in could not be verified. Check the App Service authentication and token store settings, then sign out and try again.' });
      }
      return res.status(401).json({ error: 'Sign in with the authorized work account.' });
    }
    if (!store) return res.status(503).json({ error: 'Analytics storage is unavailable.' });
    const { from, to } = req.query;
    if (typeof from !== 'string' || typeof to !== 'string' || !validRange(from, to)) {
      return res.status(400).json({ error: 'Choose a valid date range of at most 366 days.' });
    }
    try {
      return res.json({ timeZone: 'America/Toronto', from, to, days: await store.query(from, to) });
    } catch (error) {
      console.error('Analytics storage query failed:', error.message);
      return res.status(503).json({ error: 'Unable to load analytics.' });
    }
  });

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
    console.error('API error:', error.message);
    return res.status(500).json({ error: 'Something went wrong.' });
  });

  app.get(['/admin', '/privacy'], (req, res) => res.sendFile(path.join(root, 'dist', 'index.html')));
  app.use(express.static(path.join(root, 'dist')));
  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  createApp().listen(port, () => console.log(`Gutty is listening on port ${port}`));
}
