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

The contact endpoint has basic input and request-size validation but no persistent abuse protection. Before public launch, configure appropriate rate limiting or bot protection at the hosting edge and add a privacy notice appropriate to your business and form provider.

Run `npm test` for contact endpoint tests.
