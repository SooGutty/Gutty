import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnalytics } from '../src/analytics.js';

function createBrowser() {
  const storage = new Map();
  const scripts = [];
  return {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
    document: {
      referrer: 'https://example.com/search?email=private',
      createElement: () => ({}),
      head: { appendChild: (script) => scripts.push(script) },
    },
    location: { origin: 'https://gutty.ca', pathname: '/' },
    scripts,
  };
}

function calls(browser) {
  return browser.dataLayer.map((args) => Array.from(args));
}

test('analytics loads only after consent and sends sanitized page data and lead events', () => {
  const browser = createBrowser();
  const analytics = createAnalytics('G-123ABC', browser);
  analytics.applyConsent(analytics.readConsent());
  analytics.track('generate_lead');
  assert.equal(browser.scripts.length, 0);

  analytics.setConsent('granted');
  assert.equal(analytics.readConsent(), 'granted');
  assert.equal(browser.scripts.length, 1);
  assert.equal(browser.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=G-123ABC');
  assert.deepEqual(calls(browser).find(([command]) => command === 'config'), [
    'config', 'G-123ABC', { page_location: 'https://gutty.ca/', page_referrer: 'https://example.com' },
  ]);
  analytics.track('generate_lead');
  assert.deepEqual(calls(browser).at(-1), ['event', 'generate_lead']);
  analytics.setConsent('granted');
  assert.equal(calls(browser).filter(([command]) => command === 'config').length, 1);
});

test('withdrawal disables tracking and re-consent reuses the tag', () => {
  const browser = createBrowser();
  const analytics = createAnalytics('G-123ABC', browser);
  analytics.setConsent('granted');
  analytics.setConsent('denied');
  const count = calls(browser).length;
  assert.equal(browser['ga-disable-G-123ABC'], true);
  analytics.track('booking_link_click');
  assert.equal(calls(browser).length, count);
  analytics.setConsent('granted');
  assert.equal(browser['ga-disable-G-123ABC'], false);
  assert.equal(browser.scripts.length, 1);
  analytics.track('booking_link_click');
  assert.deepEqual(calls(browser).at(-1), ['event', 'booking_link_click']);
});

test('a saved choice is applied on subsequent page loads', () => {
  const browser = createBrowser();
  const first = createAnalytics('G-123ABC', browser);
  first.setConsent('granted');
  const nextBrowser = createBrowser();
  nextBrowser.localStorage = browser.localStorage;
  const next = createAnalytics('G-123ABC', nextBrowser);
  next.applyConsent(next.readConsent());
  assert.equal(nextBrowser.scripts.length, 1);
  next.setConsent('denied');
  const deniedBrowser = createBrowser();
  deniedBrowser.localStorage = browser.localStorage;
  const denied = createAnalytics('G-123ABC', deniedBrowser);
  denied.applyConsent(denied.readConsent());
  assert.equal(deniedBrowser.scripts.length, 0);
});

test('missing configuration does not load or send analytics', () => {
  const browser = createBrowser();
  const analytics = createAnalytics('', browser);
  assert.equal(analytics.enabled, false);
  analytics.setConsent('granted');
  analytics.track('generate_lead');
  assert.equal(browser.scripts.length, 0);
  assert.equal(browser.dataLayer, undefined);
});
