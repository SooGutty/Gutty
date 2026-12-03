# Gutty website

A React marketing site with a small Node.js contact endpoint. The reporting platform is not included.

## Local development

Requires Node.js 22 or later. The Azure SDK dependencies used by first-party analytics require Node.js 22.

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

Google Analytics is optional and is disabled unless a measurement ID is supplied. The site loads the Google tag only after a visitor allows Google Analytics; their choice is saved locally and can be changed using **Google Analytics preferences** in the footer. Declining or withdrawing consent stops Google Analytics on the site; previously set Google Analytics cookies may remain until they expire or are cleared in the browser. The separate first-party counts described below are not controlled by this choice.

1. In [Google Analytics](https://analytics.google.com/), create a GA4 property and a web data stream for your website. Copy its measurement ID, which starts with `G-`.
2. In the web stream's enhanced measurement settings, turn enhanced measurement off. The site sends its own initial page view and lead events; this avoids automatic form tracking and section navigation being counted as page views.
3. For local testing, add `VITE_GA_MEASUREMENT_ID=G-YOURID` to `.env`, replacing the placeholder with your actual ID, and restart Vite. This ID is public, not a secret.
4. For production, create the GitHub repository variable `VITE_GA_MEASUREMENT_ID` under **Settings > Secrets and variables > Actions > Variables**, then run the deployment workflow. The ID is embedded at build time; an App Service runtime setting alone will not change the existing build.
5. Visit the deployed site, allow analytics, and check GA4 **Reports > Realtime** or **Admin > DebugView** (with debug mode enabled, for example using Google Tag Assistant). Confirm a page view, then submit the contact form and check for `generate_lead`. If Calendly is configured, clicking its link sends `booking_link_click`; this is not confirmation of a booking. In GA4, mark `generate_lead` as a key event if desired.
6. Decline Google Analytics in a fresh browser session and confirm no Google tag is loaded; also test withdrawing consent via the footer. Use browser developer tools to check requests. Analytics blockers may prevent tracking.

The site excludes query strings and fragments from the configured page location and sends no form fields in its custom events. Review GA4 settings and data collection for your privacy obligations, and publish an appropriate privacy notice covering Google Analytics and the contact form before launch.

## First-party analytics and admin dashboard

First-party analytics is disabled by default. It counts page loads, main navigation-link clicks, successful contact responses, and booking-link clicks in daily aggregates. Page loads are not unique visitors or sessions; a booking click is not a booking. Counts can miss blocked or failed requests and can include bots or fabricated events. Dates use `America/Toronto`. No visitor identifiers, IP addresses, URLs, referrers, user agents, or form details are stored in the aggregate table. Aggregate rows are retained indefinitely. Hosting, network, and security logs may separately contain IP addresses.

The first-party collection does not ask for consent and is separate from the Google Analytics choice. Review the privacy notice at `/privacy` and obtain appropriate legal/privacy advice **before enabling collection**. Configure App Service and other platform log retention separately. The public ingestion endpoint has per-instance rate and concurrency limits, not distributed bot protection; use additional edge protection if needed and monitor costs.

### Azure setup

1. Create a general-purpose Azure Storage account and a table (for example `GuttyAnalytics`) in your chosen region. Estimate table storage and read/write transaction charges for your expected traffic and indefinite retention using the [Azure pricing calculator](https://azure.microsoft.com/pricing/calculator/); retries, dashboard reads, and abuse also incur operations. Set an Azure budget alert. App Service and any additional protection have separate costs.
2. Enable the existing App Service's system-assigned managed identity. Grant it **Storage Table Data Contributor** on the storage account or table scope. RBAC changes may take time to propagate. The server uses managed identity, not a storage key.
3. Configure App Service **Authentication** with the Microsoft identity provider and an Entra app registration limited to the intended organizational directory. Set unauthenticated requests to **Allow unauthenticated access**, so the marketing site remains public. Enable the authentication token store. The registration's web redirect URI must include `https://YOUR-HOST/.auth/login/aad/callback` for each host used. Follow [Microsoft's App Service authentication guidance](https://learn.microsoft.com/azure/app-service/configure-authentication-provider-aad).
4. Configure these App Service application settings:
   - `ANALYTICS_TABLE_ENDPOINT`: `https://YOUR-STORAGE-ACCOUNT.table.core.windows.net`.
   - `ANALYTICS_TABLE_NAME`: the table name created above.
   - `ADMIN_TENANT_ID`: the directory (tenant) ID of the work account.
   - `ADMIN_CLIENT_ID`: the application (client) ID of the Easy Auth app registration.
   - `ADMIN_OBJECT_ID`: the authorized user's immutable Entra object ID in that tenant, not their email address.
   - `FIRST_PARTY_ANALYTICS_ENABLED`: `true` after the privacy review and storage setup.
5. In GitHub **Settings > Secrets and variables > Actions > Variables**, set `VITE_FIRST_PARTY_ANALYTICS_ENABLED` to `true`, then redeploy. This frontend flag is embedded at build time; it must be enabled together with the App Service setting. Set it to `false` and redeploy to stop browser collection; disable the server setting as well. The server returns an error rather than writing if storage is unconfigured.
6. Open `/admin` on the same host, select **Sign in with your Microsoft account**, and use the authorized work account. Confirm that page loads, main navigation clicks, a successful contact test, and booking-link clicks appear for today's Toronto date. Try an unauthenticated and a different work account; neither should see data. Use a fresh browser or sign out when switching accounts.

The admin API verifies the Microsoft-signed ID token supplied by Easy Auth against the tenant's signing keys, issuer, app registration audience, expiry, tenant ID, and administrator object ID. Merely sending a forged identity header is insufficient. Keep the token store enabled and ensure all public traffic goes through App Service Authentication. Missing configuration, a missing or expired ID token, wrong accounts, or failed verification deny access; sign in again if the token has expired. Never expose admin credentials or Azure credentials through `VITE_` variables.

If sign-in returns to the dashboard login screen, check the message and App Service Log Stream. `ADMIN_OBJECT_ID` must be the Object ID of the actual user in **Microsoft Entra ID > Users**, not the Object ID of the app registration, enterprise application, or managed identity. Confirm `ADMIN_TENANT_ID` and `ADMIN_CLIENT_ID` match the app registration and that the token store is enabled. Sign out and retry on the same host used for sign-in. Do not share identity tokens, authentication cookies, or secrets while troubleshooting.

### Local development

For local collection against Azure Table Storage, sign in with `az login`, grant that identity access to the table, and set `ANALYTICS_LOCAL_AZURE_CLI=true`, `FIRST_PARTY_ANALYTICS_ENABLED=true`, `ANALYTICS_TABLE_ENDPOINT`, and `ANALYTICS_TABLE_NAME` in the server environment. Set `VITE_FIRST_PARTY_ANALYTICS_ENABLED=true` in `.env` and restart Vite. The Azure CLI credential option is ignored on App Service. The dashboard cannot authenticate locally without an actual trusted Microsoft-signed ID token; tests use injected signing keys, not a production bypass.

The contact endpoint has basic input and request-size validation but no persistent abuse protection. Before public launch, configure appropriate rate limiting or bot protection at the hosting edge and add a privacy notice appropriate to your business and form provider.

Run `npm test` for the application tests.
