# Gutty website

A React marketing site with a small Node.js contact endpoint. The reporting platform is not included.

## Local development

Requires Node.js 20.19 or later.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`. Set `POSTMARK_SERVER_TOKEN` to your Postmark server API token and set `POSTMARK_FROM_EMAIL` to a sender verified in Postmark. `CONTACT_TO_EMAIL` is the inquiry recipient.
3. In one terminal run `node --env-file=.env --watch server.js`. In another run `npm run dev`, then open the Vite URL shown in the terminal. The Vite server proxies contact submissions to port 3000.

Without valid Postmark settings the form reports that it is unavailable; visitors can still use the email link. Do not put the Postmark token in a `VITE_` variable or commit it to source control. Contact messages are sent to Postmark and emailed to the configured recipient; don't submit sensitive information through the form.

To enable booking, set `VITE_CALENDLY_URL` to your HTTPS Calendly link in `.env`. Vite embeds this public value in the frontend at build time. Until configured, the site invites visitors to arrange a conversation by email.

## Production and Azure App Service

Run `npm run build`, then `npm start`; the Node server serves the built site and `/api/contact` on `PORT` (or 3000 locally).

The GitHub Actions workflow deploys pushes to `main` and can also be run manually:

1. Create a Linux Azure App Service using Node.js 22, with `npm start` as its startup command. The workflow builds the app and includes production dependencies, so disable App Service build automation (`SCM_DO_BUILD_DURING_DEPLOYMENT=false`).
2. In GitHub repository settings, add the variable `AZURE_WEBAPP_NAME` with the App Service name and the secret `AZURE_WEBAPP_PUBLISH_PROFILE` with the downloaded App Service publish profile. Publish-profile deployment requires SCM basic authentication to be enabled on the App Service.
3. Optionally add the GitHub repository variable `VITE_CALENDLY_URL` with the public HTTPS Calendly link. It is embedded in the frontend at build time, so changing it requires another deployment.
4. Configure `POSTMARK_SERVER_TOKEN`, `POSTMARK_FROM_EMAIL`, and optionally `CONTACT_TO_EMAIL` as App Service application settings. The local `.env` file is not deployed.

A Postmark account, a verified sender, and an appropriate outbound message stream are required for delivery. Verify the form and sender in the deployed environment before directing visitors to the site.

## Google Analytics 4

Analytics is optional and is disabled unless a measurement ID is supplied. The site loads the Google tag only after a visitor allows analytics; their choice is saved locally and can be changed using **Analytics preferences** in the footer. Declining or withdrawing consent stops analytics on the site; previously set Google Analytics cookies may remain until they expire or are cleared in the browser.

1. In [Google Analytics](https://analytics.google.com/), create a GA4 property and a web data stream for your website. Copy its measurement ID, which starts with `G-`.
2. In the web stream's enhanced measurement settings, turn enhanced measurement off. The site sends its own initial page view and lead events; this avoids automatic form tracking and section navigation being counted as page views.
3. For local testing, add `VITE_GA_MEASUREMENT_ID=G-YOURID` to `.env`, replacing the placeholder with your actual ID, and restart Vite. This ID is public, not a secret.
4. For production, create the GitHub repository variable `VITE_GA_MEASUREMENT_ID` under **Settings > Secrets and variables > Actions > Variables**, then run the deployment workflow. The ID is embedded at build time; an App Service runtime setting alone will not change the existing build.
5. Visit the deployed site, allow analytics, and check GA4 **Reports > Realtime** or **Admin > DebugView** (with debug mode enabled, for example using Google Tag Assistant). Confirm a page view, then submit the contact form and check for `generate_lead`. If Calendly is configured, clicking its link sends `booking_link_click`; this is not confirmation of a booking. In GA4, mark `generate_lead` as a key event if desired.
6. Decline analytics in a fresh browser session and confirm no Google tag is loaded; also test withdrawing consent via the footer. Use browser developer tools to check requests. Analytics blockers may prevent tracking.

The site excludes query strings and fragments from the configured page location and sends no form fields in its custom events. Review GA4 settings and data collection for your privacy obligations, and publish an appropriate privacy notice covering Google Analytics and the contact form before launch.

The contact endpoint has basic input and request-size validation but no persistent abuse protection. Before public launch, configure appropriate rate limiting or bot protection at the hosting edge and add a privacy notice appropriate to your business and form provider.

Run `npm test` for contact endpoint tests.
