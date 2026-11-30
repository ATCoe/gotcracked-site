# Customer Website Execution Audit — November 28, 2026

## Baseline and Scope

Reviewed GitHub main `577fbe55c38160e5fb1d1933258bbc018eca17e3`, which matched the clean complete November 13 checkout. Work is isolated in the November 28 checkout; earlier incomplete/dirty work was preserved.

Scope includes all 28 shipped HTML pages: the 18 main customer pages, four device-service pages, the self-service kiosk, and five phone-help pages. Reviewed request modes, appointments, pickup requests, signed evaluation authorizations, customer sign-in/OTP/logout, estimates, payment-return recovery, receipts, shipping, warranties, custom-PC requests, chat navigation, PWA behavior, store-hour selection, navigation, accessible names, headings, contact details, capitalization, and existing responsive styles.

## Fixed Findings

| Finding | Result |
| --- | --- |
| Repair-form steps attempted to focus a heading before making its step visible. | Steps become visible first; keyboard focus then lands on the heading. |
| Request and appointment success left focus on a now-hidden submit control. | Visible confirmations receive focus. |
| Reset left old `aria-invalid` state behind; field errors had no explicit association. | Fresh requests clear ARIA validation state; controls reference their inline error text. |
| Escape closed the mobile menu while focus stayed on a hidden link. | Public and account navigation return focus to the menu button. |
| Account-page mobile navigation did not lock the background scroll. | Account and public navigation now use the same open-menu scroll behavior. |
| Declined/unrepairable devices were treated as closed before pickup. | Customer account Active Repairs/Ready Now reflect actual custody, using `pickupAt` or a true closed status. The live customer-account v12 response was checked to confirm this field exists. |
| Approved or explicitly quoted zero-dollar work displayed `Pending`. | An actual zero-dollar approval/quote displays `$0.00`; an unquoted default zero remains pending. |
| Shipping/payment displays exposed lowercase internal codes. | Known tender/shipping labels and fallback code labels use readable capitalization. Customer names, model names and freeform text are preserved. |
| A temporary profile-refresh outage hid verified repairs and returned the customer to sign-in. | Transient failures retain the verified dashboard with an accessible inline status and retry. Successful retry clears the notice. Authentication failures clear records; read sequencing prevents older responses from restoring records after a newer denial or replacing newer data. |
| Kiosk reset reused the prior customer's idempotency key. | Each restarted check-in has a fresh request key and no prior submitted payload. |
| Kiosk retries rebuilt mutable details/time; old results could overwrite a restarted screen. | Retries retain the exact submitted payload; duplicate activation is ignored; generation guards stop stale requests/results crossing check-ins. A restart during the store-hours lookup stops the old API call entirely. |
| A single-word kiosk name received a fabricated `Customer` surname. | The optional surname remains empty. |
| PC survey steps/results did not receive keyboard focus. | Visible step headings and results receive focus. |
| Offline shell precached obsolete/unversioned resources instead of the current homepage design and scripts. | The worker caches the actual first-paint resource URLs, current artwork and changed script versions. Private account/API/authorization routes remain network-only. |
| Offline background refresh and cache-quota failures could leave unhandled rejections. | Cached content/network success remain usable when refresh or cache storage fails. |
| Existing browser-audit coverage listed only nine routes/two widths. | The audit inventory now includes 23 customer routes at desktop, tablet and mobile widths. This is future audit coverage, not a claim that screenshots were captured in this local audit. |
| `npm test` covered only two JS suites and depended on an unavailable Python command. | The portable Node runner executes all 20 synthetic suites; `test:links` performs exact-case route/resource checks. |

## Verification

- All 15 pre-existing JavaScript execution suites passed before changes.
- Final `node scripts/run-tests.mjs`: **20/20 suites passed**.
- Added/expanded runtime checks include 18 navigation checks, 31 customer-record lifecycle/price/label checks, 22 offline-shell/failure checks, and 15 kiosk retry/reset/race checks.
- Actual account-module authentication/refresh suite: **23 scenarios pass**, including 503 retention/retry, 401/403 clearing, expired-session response ordering, newer-profile ordering, stale identity changes and initial unverified failures.
- Exact-case internal-route/resource/fragment, unique-ID and image-alt audit: **1,054 checks across 28 HTML pages passed**.
- Existing mocked account authentication, OTP, estimate revision, sign-out races, payment-return recovery, request/appointment submissions, custom-PC failures, chat navigation, store hours, private-route cache isolation and action-text contrast regressions pass.
- Normal/hover primary-action text contrast remains above 4.5:1 in the existing contrast suite.
- Syntax checks on changed runtime modules and CRLF-aware `git diff --check` pass.

## Layout and Content Review

The existing primary CSS includes a valid automatic header-height reset; an initial suspected fixed-height conflict was investigated and ruled out. No speculative spacing or graphic redesign was introduced without rendered evidence. The current shell's key breakpoints are 980px for mobile navigation, 700px for main responsive layouts and 380px for compact adjustments. Existing branding, original logo, etchings, manufacturer/model casing, address, phone, legal authorization text and live shop-hour configuration were preserved. Kiosk control labels/headings were aligned with the site's Title Case convention.

## Remaining Verification Boundaries

Root owns browser inspection and publication. Rendered screenshots at desktop/tablet/mobile widths and the actual post-deployment smoke check must be recorded by that final integration step. This agent did not control a browser or publish.

All mutations in tests used synthetic in-memory data/transports. No live lead, appointment, signature, message, payment, refund, inventory or customer record was created or changed. Live customer-account/public-intake source was read only to verify response/optional-name contracts. Online checkout/provider behavior, real OTP delivery, kiosk hardware and physical customer check-in require their existing authorized operational checks; they were not simulated as live success here.

## Integrated Browser Verification

The primary agent verified preview commit `26f8bd94e34102247fc50fe9c596980cb4692630` at the immutable Cloudflare preview. Actual account HTML/CSS/JavaScript displayed synthetic pending-pickup declined/unrepairable devices, recorded-pickup history and an approved $0 repair. Desktop (1440px), tablet (768px) and phone (390px) layouts were inspected; the 390px document had no horizontal overflow. A simulated 503 retained verified records and showed Try Again; the retry succeeded. Empty-account rendering, menu scroll locking and Escape focus return were observed. The actual estimate form was advanced through validation and both next-step headings; focus landed on visible H3 headings and the review remained Estimate Only. No request, consent, login, OTP, payment or customer message was submitted. Homepage desktop/phone baselines were inspected separately.
