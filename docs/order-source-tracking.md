# Mailing Memories — Order Source Tracking

## What changes
On initial entry to the website, the browser stores a small first-touch source record for the current tab. When a customer starts the existing Stripe Checkout, that source is placed in the Checkout Session and PaymentIntent metadata. A completed payment can therefore be attributed without changing the order database or processing. Fields: `acqSource`, `acqMedium`, `acqCampaign`, `acqReferrer` (hostname only), `acqLanding` (path only).

This does **not** identify a person, infer a source for historic payments, or guarantee identification of traffic when social applications strip referrers. `direct_or_unknown` explicitly means attribution is unavailable, not proof of a typed URL.

## Link examples (after production release)
- Facebook Page: https://mailingmemories.com/?utm_source=facebook&utm_medium=social&utm_campaign=page
- Instagram bio: https://mailingmemories.com/?utm_source=instagram&utm_medium=social&utm_campaign=bio
- Email outreach: https://mailingmemories.com/?utm_source=email&utm_medium=email&utm_campaign=outreach
- Holiday Facebook post: https://mailingmemories.com/?utm_source=facebook&utm_medium=social&utm_campaign=holiday_2026

## How to inspect the source
Stripe Dashboard → Payments → select a payment → linked Checkout Session or PaymentIntent → Metadata. Source/medium/campaign tags appear only for Checkout Sessions created after deployment of this change. Ask ChatGPT to summarize new Mailing Memories live payments grouped by `acqSource` after deployment.

## Release controls
- Requires green GitHub Actions tests (including orderAttribution.test.ts), TypeScript, and build.
- Verify the deploy preview has **isolated test-mode** Stripe/Supabase credentials before attempting checkout. Preview may inherit production credentials: do not place real/test customer payments through it until isolation is verified.
- Do not alter or bypass existing checkout, durable order storage, webhook, idempotency, or fulfillment tests.
- Do not release merely because the frontend builds. Separately test Stripe metadata in sandbox.
- Merge PR only after release checks. This commit intentionally does not activate Google Analytics.
- For GA4 traffic acquisition and ecommerce reporting, connect the existing GA4 property and obtain its G- measurement ID; no tag is assumed to exist.
