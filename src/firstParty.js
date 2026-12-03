export const firstPartyEnabled = import.meta.env.VITE_FIRST_PARTY_ANALYTICS_ENABLED === 'true';

export function trackFirstParty(event) {
  if (!firstPartyEnabled) return;
  fetch('/api/analytics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
    credentials: 'omit',
    keepalive: true,
  }).then((response) => {
    if (!response.ok) console.error(`First-party analytics failed (HTTP ${response.status}).`);
  }).catch((error) => console.error('First-party analytics request failed:', error));
}
