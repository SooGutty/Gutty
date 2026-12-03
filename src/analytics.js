const consentKey = 'gutty-analytics-consent';

export function createAnalytics(measurementId, browser) {
  const enabled = /^G-[A-Z0-9]+$/i.test(measurementId || '');
  let started = false;
  let consent = null;

  if (measurementId && !enabled) {
    console.error('Invalid Google Analytics measurement ID.');
  }

  function readConsent() {
    try {
      const value = browser.localStorage.getItem(consentKey);
      return value === 'granted' || value === 'denied' ? value : null;
    } catch (error) {
      console.error('Unable to read analytics consent:', error);
      return null;
    }
  }

  function applyConsent(value) {
    if (value === consent && started) return;
    consent = value;
    if (!enabled) return;
    browser[`ga-disable-${measurementId}`] = value !== 'granted';
    if (value !== 'granted') return;

    try {
      if (!started) {
        browser.dataLayer = browser.dataLayer || [];
        browser.gtag = function () { browser.dataLayer.push(arguments); };
        browser.gtag('consent', 'default', {
          analytics_storage: 'denied',
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied',
        });
        browser.gtag('js', new Date());
        const script = browser.document.createElement('script');
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
        script.onerror = () => console.error('Unable to load Google Analytics.');
        browser.document.head.appendChild(script);
        started = true;
      }
      browser.gtag('consent', 'update', { analytics_storage: 'granted' });
      browser.gtag('config', measurementId, {
        page_location: `${browser.location.origin}${browser.location.pathname}`,
        page_referrer: browser.document.referrer ? new URL(browser.document.referrer).origin : '',
      });
    } catch (error) {
      console.error('Unable to initialize Google Analytics:', error);
    }
  }

  function setConsent(value) {
    if (value !== 'granted' && value !== 'denied') {
      throw new Error('Invalid analytics consent choice.');
    }
    try {
      browser.localStorage.setItem(consentKey, value);
    } catch (error) {
      console.error('Unable to save analytics consent:', error);
    }
    applyConsent(value);
  }

  function track(eventName) {
    if (!enabled || consent !== 'granted' || !started) return;
    try {
      browser.gtag('event', eventName);
    } catch (error) {
      console.error('Unable to send analytics event:', error);
    }
  }

  return { enabled, consentKey, readConsent, applyConsent, setConsent, track };
}
