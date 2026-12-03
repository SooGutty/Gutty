import { useEffect, useState } from 'react';
import { createAnalytics } from './analytics.js';
import { firstPartyEnabled, trackFirstParty } from './firstParty.js';

const emailAddress = 'joshua@gutty.ca';
const analytics = createAnalytics(import.meta.env.VITE_GA_MEASUREMENT_ID, window);
const configuredCalendly = import.meta.env.VITE_CALENDLY_URL;
let calendlyUrl = '';
try {
  const url = new URL(configuredCalendly);
  if (url.protocol === 'https:' && (url.hostname === 'calendly.com' || url.hostname === 'www.calendly.com')) {
    calendlyUrl = url.href;
  }
} catch {
  // Booking stays unavailable until a valid Calendly URL is configured.
}

const Arrow = ({ diagonal = false }) => <span aria-hidden="true">{diagonal ? '↗' : '→'}</span>;

const services = [
  {
    number: '01',
    title: 'Bring your data together',
    description: 'Spreadsheets, business systems, forms, and other data sources become the starting point for a more consistent reporting process.',
  },
  {
    number: '02',
    title: 'Make it yours',
    description: 'Turn your information into clear, branded Word and PDF reports, designed around what your team and clients actually need.',
  },
  {
    number: '03',
    title: 'Put reporting on repeat',
    description: 'Reduce the manual work with an automated reporting workflow designed for your schedule, with summaries and delivery options that fit.',
  },
];

const steps = [
  ['Let’s talk', 'Tell me about the reports you create and where your information lives.'],
  ['Design the right report', 'I’ll map out a practical solution around your needs, audience, and brand.'],
  ['Make it automatic', 'I’ll build an automated workflow that turns your information into a report you can use.'],
];

function ReportIllustration() {
  return (
    <div className="visual" aria-hidden="true">
      <div className="visual-grid" />
      <div className="report-card">
        <div className="report-top"><span className="report-logo">g<span>.</span></span><span className="report-label">THE MONTHLY REPORT</span><span>•••</span></div>
        <div className="report-eyebrow">YOUR BUSINESS, AT A GLANCE</div>
        <div className="report-title">A clearer picture.<br /><span>Every time.</span></div>
        <div className="report-rule" />
        <div className="report-stat-row"><div><span className="fake-label">PERFORMANCE OVERVIEW</span><div className="fake-line wide" /><div className="fake-line short" /></div><div className="report-icon">↗</div></div>
        <div className="chart"><span /><span /><span /><span /><span /><span /><span /></div>
        <div className="chart-caption"><span>YOUR DATA</span><span>READY TO SHARE</span></div>
        <div className="report-bottom"><span>Thoughtful reporting, made simple.</span><span>01 / 04</span></div>
      </div>
      <div className="floating-note"><span className="note-icon">✓</span><span><strong>Ready to share</strong><small>Beautifully put together</small></span></div>
      <div className="visual-caption"><span className="caption-dot" /> A LITTLE LESS MANUAL. A LOT MORE MEANINGFUL.</div>
    </div>
  );
}

function ContactForm() {
  const [status, setStatus] = useState({ type: 'idle', message: '' });

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setStatus({ type: 'sending', message: 'Sending your message…' });
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok) {
        setStatus({ type: 'error', message: result.error || 'Unable to send. Please email me instead.' });
        return;
      }
      form.reset();
      setStatus({ type: 'success', message: 'Thanks for reaching out. Your message has been sent.' });
      analytics.track('generate_lead');
      trackFirstParty('contact_success');
    } catch {
      setStatus({ type: 'error', message: 'Unable to send. Please check your connection or email me instead.' });
    }
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      <div className="form-heading"><span>START A CONVERSATION</span><span>↗</span></div>
      <div className="field-row">
        <label>Your name <span>*</span><input name="name" autoComplete="name" required minLength="2" maxLength="100" placeholder="Jane Smith" /></label>
        <label>Work email <span>*</span><input name="email" type="email" autoComplete="email" required maxLength="254" placeholder="jane@company.com" /></label>
      </div>
      <label>Company <span className="optional">(optional)</span><input name="company" autoComplete="organization" maxLength="100" placeholder="Your company" /></label>
      <label>What can I help with? <span>*</span><textarea name="message" required minLength="10" maxLength="5000" rows="4" placeholder="Tell me a little about your reporting needs." /></label>
      <div className="trap" aria-hidden="true"><label>Website<input name="website" tabIndex="-1" autoComplete="off" /></label></div>
      <p className="form-note">Please don’t include sensitive or confidential information.</p>
      <button className="button button-dark form-submit" type="submit" disabled={status.type === 'sending'}>Send your message <Arrow /></button>
      {status.type === 'success' ? (
        <div className="form-status success" role="status" aria-live="polite">
          <span className="form-status-icon" aria-hidden="true">✓</span>
          <p>{status.message}</p>
        </div>
      ) : (
        <p className={`form-status ${status.type}`} role="status" aria-live="polite">{status.message}</p>
      )}
    </form>
  );
}

export default function App() {
  const [consent, setConsent] = useState(() => analytics.readConsent());
  const [showPrivacy, setShowPrivacy] = useState(() => analytics.enabled && !analytics.readConsent());

  useEffect(() => {
    analytics.applyConsent(analytics.readConsent());
    trackFirstParty('page_view');
    function syncConsent(event) {
      if (event.key !== analytics.consentKey && event.key !== null) return;
      const value = analytics.readConsent();
      analytics.applyConsent(value);
      setConsent(value);
      setShowPrivacy(!value);
    }
    window.addEventListener('storage', syncConsent);
    return () => window.removeEventListener('storage', syncConsent);
  }, []);

  function chooseConsent(value) {
    analytics.setConsent(value);
    setConsent(value);
    setShowPrivacy(false);
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="container nav">
          <a className="brand" href="#top" aria-label="Gutty home">gutty<span>.</span></a>
          <nav aria-label="Main navigation"><a href="#services" onClick={() => trackFirstParty('nav_services')}>What I do</a><a href="#process" onClick={() => trackFirstParty('nav_process')}>How it works</a><a href="#about" onClick={() => trackFirstParty('nav_about')}>About me</a><a href="#contact" onClick={() => trackFirstParty('nav_contact')}>Contact</a></nav>
        </div>
      </header>
      <main id="main">
        <section className="hero" id="top">
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="eyebrow"><span className="eyebrow-dot" /> AUTOMATED REPORTING, TAILORED TO YOUR NEEDS</div>
              <h1>Good data deserves a <em>great report.</em></h1>
              <p className="hero-description">Less time pulling data together. More time doing what you do best. I turn your data into automatically generated polished reports that work for your business.</p>
              <div className="hero-actions"><a className="button button-dark" href="#contact">Let’s talk reports <Arrow /></a><a className="text-link" href="#services">See how it works <span>↓</span></a></div>
              <p className="hero-assurance">Quotes and consultations are free.</p>
              <div className="hero-footnote"><span className="footnote-line" /><span>FROM SPREADSHEETS, DATABASES, SHAREPOINT, AND ANY OTHER SOURCE,<br />TO SOMETHING SPECIAL</span></div>
            </div>
            <ReportIllustration />
          </div>
        </section>

        <section className="intro-band"><div className="container intro-band-inner"><p>THE IDEA IS SIMPLE</p><h2>You have the information.<br /><span>I help you make it meaningful.</span></h2><span className="intro-symbol">✳</span></div></section>

        <section className="section services" id="services">
          <div className="container">
            <div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> WHAT I DO</div><h2>Better reports.<br /><em>Less busywork.</em></h2></div></div>
            <div className="service-grid">{services.map((service) => <article className="service-card" key={service.number}><div className="service-card-top"><span>{service.number} / 03</span><span className="service-arrow">↗</span></div><div className={`service-graphic graphic-${service.number}`} aria-hidden="true"><span /><span /><span /></div><h3>{service.title}</h3><p>{service.description}</p></article>)}</div>
          </div>
        </section>

        <section className="audience"><div className="container audience-inner"><div><div className="eyebrow light-eyebrow"><span className="eyebrow-dot" /> MADE FOR YOUR WAY OF WORKING</div><h2>Whatever you report on,<br /><em>make it easier.</em></h2></div><div className="audience-copy"><p>From simple outputs like client updates and internal summaries, to complex analysis made simple, good reporting helps people make better decisions. If your team regularly gathers data and builds reports by hand, there’s a better way to spend that time.</p><div className="tags"><span>Agencies</span><span>Accounting firms</span><span>IT providers</span><span>Professional services</span><span>Construction</span><span>Manufacturing</span><span>Real estate</span><span>And more</span></div></div></div></section>

        <section className="section process" id="process"><div className="container process-layout"><div><div className="eyebrow"><span className="eyebrow-dot" /> HOW IT WORKS</div><h2>A little clarity<br /><em>goes a long way.</em></h2><p className="process-intro">No one-size-fits-all solution here. I start with the way you work and build from there.</p><a className="text-link process-link" href="#contact">Tell me what you need <Arrow /></a></div><div className="steps">{steps.map(([title, description], index) => <article className="step" key={title}><span className="step-number">0{index + 1}</span><div><h3>{title}</h3><p>{description}</p></div><span className="step-arrow" aria-hidden="true">↗</span></article>)}</div></div></section>

        <section className="about-section" id="about"><div className="container about-layout"><div><div className="eyebrow"><span className="eyebrow-dot" /> A LITTLE ABOUT ME</div><h2>Built on experience.<br /><em>Made personal.</em></h2></div><p>I’m Joshua, a technology engineer with over 20 years of experience building data driven technology solutions and leading teams. I spent my early years developing solutions to fill gaps in the healthcare industry, founded Digital Grounds and Union Powered, and taught software and app development in postsecondary education. Gutty is my personal, hands-on freelance practice: I work directly with you to turn your reporting headaches into a practical solution.</p></div></section>

        <section className="contact-section" id="contact"><div className="container contact-layout"><div className="contact-copy"><div className="eyebrow"><span className="eyebrow-dot" /> LET’S MAKE REPORTING EASIER</div><h2>Let’s make<br /><em>something good.</em></h2><p>Have a report that takes too much time? Tell me about it. I’d love to hear what you’re working on.</p><div className="contact-detail"><span>EMAIL ME</span><a href={`mailto:${emailAddress}`}>{emailAddress} <Arrow diagonal /></a></div><div className="contact-detail"><span>PREFER TO CHAT?</span>{calendlyUrl ? <a href={calendlyUrl} target="_blank" rel="noreferrer" onClick={() => { analytics.track('booking_link_click'); trackFirstParty('booking_click'); }}>Book a conversation <Arrow diagonal /></a> : <p>Online booking is coming soon. Email me to arrange a conversation.</p>}</div></div><ContactForm /></div></section>
      </main>
      <footer><div className="container footer-inner"><a className="brand footer-brand" href="#top">gutty<span>.</span></a><p>Good data. Better stories.</p><span>© {new Date().getFullYear()} Gutty</span><a className="privacy-link" href="/privacy">Privacy</a>{analytics.enabled && <button className="privacy-link" type="button" onClick={() => setShowPrivacy(true)}>Google Analytics preferences</button>}<a href="#top">Back to top ↑</a></div></footer>
      {analytics.enabled && showPrivacy && (
        <section className="privacy-banner" aria-labelledby="privacy-title">
          <h2 id="privacy-title">Google Analytics preferences</h2>
          <p>With your permission, Google Analytics uses cookies to measure visits and interactions. Form details are not sent to Analytics. You can change this choice in the footer.{firstPartyEnabled && ' Separately, this site collects first-party aggregate counts without analytics cookies.'} <a href="/privacy">Privacy notice</a>.</p>
          {consent && <p>Current choice: Google Analytics {consent === 'granted' ? 'allowed' : 'declined'}.</p>}
          <div className="privacy-actions">
            <button type="button" className="button button-dark" onClick={() => chooseConsent('granted')}>Allow Google Analytics</button>
            <button type="button" className="button privacy-decline" onClick={() => chooseConsent('denied')}>Decline Google Analytics</button>
          </div>
        </section>
      )}
    </>
  );
}
