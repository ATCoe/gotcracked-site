/*
 * The production kiosk is served from https://gotcracked.co/kiosk/ and uses
 * the same public-intake Edge Function as the customer repair form.  That
 * function owns validation, rate limiting, staff notifications, and the
 * shared Portal records. No secret belongs in this file.
 *
 * The kiosk uses a small public-only transport. `?demo=1` enables a local,
 * non-persistent QA receipt.
 */
window.GOTCRACKED_KIOSK_CONFIG = window.GOTCRACKED_KIOSK_CONFIG || {
  apiUrl: 'https://uvpmmbioerejeyybfntb.supabase.co',
  publicApiKey: 'sb_publishable_CmcUD2ze8lhj4HvlMfoYiQ_DGG_xabb',
  intakeFunction: 'public-intake',
  requestTimeoutMs: 9000,
  timezone: 'America/New_York'
};

