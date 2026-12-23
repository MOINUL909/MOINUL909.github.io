# Moinul Islam — GitHub Pages portfolio update

This package preserves the supplied original portfolio style (including the purple gradients, layouts, animations, original academic data and CV). It adds a matching enquiry form and visitor statistics. Your only advertised portfolio address remains:

https://moinul909.github.io/

The public frontend calls your existing Vercel analytics API, whose address is already configured. It sends enquiries directly to your Formspree form endpoint after you create the form. No Redis credentials or email account passwords are in the public files.

## 1. Prepare visitor analytics in the existing Vercel project

The API at https://moinulislam-bice.vercel.app/api/analytics already exists. You do not need to deploy another Vercel project. In Project Settings → Environment Variables, set these three variables for Production and redeploy:

| Name | Value |
|---|---|
| UPSTASH_REDIS_REST_URL | https://crisp-viper-261105.upstash.io |
| UPSTASH_REDIS_REST_TOKEN | The regular secret TOKEN from your Upstash database (not readonly) |
| ANALYTICS_ALLOWED_ORIGINS | https://moinul909.github.io |

The allowed origin must not have a trailing slash. Ensure each variable applies to Production.

When this package was tested, the existing endpoint responded but rejected cross-origin requests (403) and reported unconfigured storage on a read-only request without Origin (503). These are deployment configuration issues; adding the three variables and redeploying should resolve them if the values are correct.

After redeploying, open https://moinulislam-bice.vercel.app/api/analytics directly. It should return JSON containing numbers for total, today, countries, 30 daily entries and locations. A fresh database legitimately returns zero counts. This GET request does not register a visit.

If you want only the GitHub address to appear as a public website, you may optionally configure a redirect from the Vercel project root / to https://moinul909.github.io/ while leaving /api/analytics functional. Do not redirect /api/analytics. The Vercel API must remain available for the GitHub site.

## 2. Activate the email contact form

1. Go to https://formspree.io/ and create an account.
2. Create a New Form, named Moinul Portfolio Enquiries.
3. Configure the recipient/notification email as islam2205101592@diu.edu.bd, and complete any email verification that Formspree requests.
4. Copy the public form endpoint, which looks like https://formspree.io/f/abcdefgh. The letters are only an example; use the actual endpoint.
5. Open website/site-config.js. Replace the empty value for contactFormEndpoint with your actual form endpoint. Leave analyticsEndpoint unchanged. Save the file.

The contact form already includes name, email, subject, enquiry type, message, required validation, a honeypot and AJAX submission. The visitor stays on the website. Successful submission is reported only after the form service accepts it. Failed submission preserves what the visitor typed. Email delivery itself depends on the form service notification configuration; send a real test and confirm it arrives.

If Formspree is not configured, the form stays visibly disabled instead of pretending to send email. Existing contact details remain available.

## 3. Publish the updated website on GitHub Pages

Open your existing repository at https://github.com/MOINUL909/MOINUL909.github.io.

IMPORTANT: Upload the CONTENTS of the website/ folder to the repository's publishing root, not the website folder itself. Keep the existing repository name. If your site currently publishes from /docs rather than the root, put the contents there instead. Make a backup first.

Required files:
- index.html
- style.css
- app.js
- data.json
- site-config.js
- site-extras.js
- Moinul.webp
- Curriculum_Vitae.pdf
- .nojekyll (empty file, disables unnecessary Jekyll processing; create it in the repository if your upload UI hides dotfiles)

The original author-supplied CSS is preserved unchanged at the start of style.css, with matching styles appended for the two new features. The data source remains data.json. No framework, build command or paid hosting is required for the GitHub Pages frontend.

Go to repository Settings → Pages. Verify the publishing branch and folder, generally main and /(root). Wait until the GitHub deployment completes and visit https://moinul909.github.io/.

## 4. Verify

- Check that the original portfolio sections, photograph, layout, CV link and navigation work.
- Scroll to Get In Touch, complete the form and submit. Check the recipient's email and Formspree dashboard.
- Scroll to Visitor Statistics. It should display a live total, today's visits, countries, a daily 7/30-day chart and daily/all-time country summaries.
- Refresh the page in the same tab; the same Dhaka-day session should not count again. A new tab/browser session may count again.
- Use the Refresh button in the analytics panel; it retrieves data without registering another visit.
- Test on mobile and desktop after deployment.

## Visitor data and limitations

The API stores estimates of browser-tab visits, deduplicated by random session ID per Dhaka calendar day. It is not a count of verified unique people. Only an ephemeral SHA-256 hash of the random ID is stored for deduplication (48-hour expiry per day). The geographic attribute is country-level, based on approximate network geolocation. Unknown locations are shown when no country can be determined, and are excluded from the count of countries reached. No raw IP or precise location is stored by the application code. Hosting infrastructure may separately log requests. VPNs and proxies can alter the reported country. Basic bot filtering and deduplication are not strong anti-fraud controls. The visitor can opt out of future visits, and the frontend honours DNT/GPC. Opting out does not erase aggregate counts already recorded.

Counts begin when the database is connected; historical GitHub traffic is not automatically available. No mock visitor counts are included on the live page.

Review privacy and applicable notice/consent requirements before publishing. The supplied CV and academic content were preserved, including contact information; review the public CV/address/phone before uploading. This package fixes the original broken portrait/OG image path, removes a placeholder Scholar URL and replaces a nonexistent Referees navigation link with Visitors. Add your verified Google Scholar URL later if desired.

## Test locally (optional)

Serve the website directory rather than opening index.html from file://, because the original portfolio loads data.json via fetch:

    cd website
    python -m http.server 8000

Visit http://localhost:8000. The analytics API only allows the configured origins; localhost may be rejected unless explicitly allowed. Do not add development origins to Production unless necessary.

Automated tests (from the archive root):
    node --test tests/site-extras.test.mjs
    cd optional-vercel-api
    npm test

The tests use mock browser/service and Redis responses; they do not send actual contact emails or record test visits. JavaScript syntax, internal links, assets, and original stylesheet preservation were also tested. Live visual browser rendering was unavailable in the development environment; review it after deployment.

## Optional backend recovery folder

The optional-vercel-api/ folder contains the API-only equivalent of the existing analytics backend and tests. Normally you do NOT need to use it. If replacing the existing Vercel project's frontend with an API-only service is desired, use that folder as the Vercel project's root and retain the same three environment variables and Redis namespace (moinul-portfolio-v1), so existing statistics remain intact. Do not upload this folder to GitHub Pages. Its root points visitors to the canonical GitHub website. An existing deployment built from the previous portfolio may have different Build and Output Settings; reset them to the new API-only defaults if you choose to replace it.
