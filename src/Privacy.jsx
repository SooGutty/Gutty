import { useEffect } from 'react';
import { firstPartyEnabled, trackFirstParty } from './firstParty.js';

export default function Privacy() {
  useEffect(() => { trackFirstParty('page_view'); }, []);
  return (
    <main className="admin container">
      <header className="admin-header"><a className="brand" href="/">gutty<span>.</span></a><a href="/">Back to website</a></header>
      <h1>Privacy.</h1>
      <div className="admin-panel privacy-copy">
        <h2>Website analytics</h2>
        {firstPartyEnabled && <p>Gutty collects first-party daily counts of page loads, main navigation clicks, successful contact submissions, and booking link clicks. These counts do not use analytics cookies or visitor identifiers and are retained indefinitely. The counts do not contain contact form details, IP addresses, or full URLs. Hosting and security services may separately process network information such as IP addresses.</p>}
        <p>With your permission, Google Analytics uses cookies to measure visits and interactions. You can change this choice using Google Analytics preferences in the website footer.{firstPartyEnabled && ' Your choice for Google Analytics does not control first-party counts.'}</p>
        <h2>Contact form</h2>
        <p>Contact form details are sent to Postmark and emailed to Gutty to respond to your inquiry. Please do not include sensitive or confidential information.</p>
        <p>For privacy questions, email <a href="mailto:joshua@gutty.ca">joshua@gutty.ca</a>.</p>
      </div>
    </main>
  );
}
