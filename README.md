# STRIKE OF A RONIN — App #4 separate GitHub Pages test

## Purpose
This is a separate public prototype. **Never replace the current App #4 Apps Script files with these.** Original dashboard visuals, JavaScript, data calculations, and 30-second refresh are preserved, apart from replacing `google.script.run` transport with a read-only JSONP bridge.

## 1. Create a NEW Google Apps Script project
Name it `STRIKE OF A RONIN APP4 PUBLIC TEST API`. Paste the full `Public_App4_Test_API_Code.gs` into the NEW project's `Code.gs`. Do not attach it to the live project. Deploy as Web app with Execute as Me, Who has access Anyone. Obtain new `/exec` URL. This API exposes public entry information and uses a strict method allowlist.

## 2. Configure frontend
Set `window.RONIN_APP4_API_URL` in `ronin-api-config.js` to the new TEST API `/exec` URL. An updated ready-to-upload file can be supplied once the URL is known.

## 3. Create a NEW public GitHub repository
Recommended `ronin-app4-mobile-test`, upload `index.html`, `ronin-api-config.js`, `ronin-api-bridge.js`, `.nojekyll` at root. Do NOT upload `Public_App4_Test_API_Code.gs` to the public repo unless you explicitly want to publish the backend source. Settings > Pages > Deploy from branch > main / root.

## 4. Test
Test the new URL in Facebook Messenger, main Facebook App, Chrome regular/Incognito, Google App, Safari on mobile and desktop. Verify category counts, entry searches, winners, award rotation, official results M/N Prince names, and the 30-second refresh. Public JSONP scripts may fail depending on Google redirects or signed-in account state; no universal access is guaranteed.

## Limitations and safety
- No production deploy or changes to Apps #1-#4 are performed by this package.
- `getDashboardCriticalData` and public result payloads are intentionally publicly accessible, including visible participant data already shown in App #4. Confirm permission to publish that information.
- Backend data returned by existing result functions can still contain fields beyond the visual display; review before broader publication.
- Current image assets in App #4 source still point to Google Drive where originally configured; these were not automatically substituted with a potentially different banner image.
- This test does not change the design, default data calculations, or timer settings. It changes only the hosting and data transport for a separate prototype.
