(() => {
  'use strict';

  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) => [...context.querySelectorAll(selector)];
  const escapeHTML = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
  const safePublicUrl = value => { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : '#'; } catch { return '#'; } };
  const intakeFailure = async (error, data) => {
    let detail = data?.error;
    if (!detail && error?.context?.json) {
      try { detail = (await error.context.json())?.error; } catch { /* The service did not return JSON. */ }
    }
    const message = String(detail || '');
    if (/too many|rate limit/i.test(message)) return 'Too many requests right now. Please wait a few minutes and try again.';
    if (/closed|appointment window|unavailable time/i.test(message)) return 'That time is unavailable. Please choose another day or time.';
    if (/required|invalid|consent/i.test(message) && message.length < 180) return message;
    return 'We could not save your request. Please try again or call (540) 315-4545.';
  };
  const SOCIAL_PLATFORMS = [
    { label:'YouTube', key:'youtube_channel_url', hosts:['youtube.com','youtu.be'], icon:'/assets/social/youtube-official.png' },
    { label:'TikTok', key:'tiktok_profile_url', hosts:['tiktok.com'], icon:'/assets/social/tiktok-official.png' },
    { label:'Instagram', key:'instagram_profile_url', hosts:['instagram.com'], icon:'/assets/social/instagram-official.svg' },
    { label:'Facebook', key:'facebook_profile_url', hosts:['facebook.com','fb.com'], icon:'/assets/social/facebook-official.png' }
  ];
  const safePlatformUrl = (value, hosts) => {
    const safe = safePublicUrl(value);
    if (safe === '#') return '#';
    const host = new URL(safe).hostname.toLowerCase().replace(/^www\./,'');
    return hosts.some(allowed => host === allowed || host.endsWith('.' + allowed)) ? safe : '#';
  };
  const socialLinksMarkup = settings => SOCIAL_PLATFORMS.map(platform => ({...platform,url:safePlatformUrl(settings?.[platform.key],platform.hosts)})).filter(platform => platform.url !== '#').map(platform => `<a class="social-profile-button" href="${platform.url}" target="_blank" rel="noopener noreferrer"><span class="social-profile-icon"><img src="${platform.icon}" alt="" loading="lazy" decoding="async"></span><span>${platform.label}</span><span aria-hidden="true">↗</span></a>`).join('');
  const localDateISO = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const formatUpdatedAt = value => { const date = value ? new Date(value) : null; return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : 'recently'; };
  const formatHour = value => { const [hour,minute] = String(value || '').split(':').map(Number); if (!Number.isFinite(hour)) return ''; const date = new Date(2000,0,1,hour,minute||0); return date.toLocaleTimeString([], { hour:'numeric', minute:minute ? '2-digit' : undefined }); };
  const storeHoursMarkup = hours => {
    if (!hours || typeof hours !== 'object') return '';
    const rows = [['mon','Monday'],['tue','Tuesday'],['wed','Wednesday'],['thu','Thursday'],['fri','Friday'],['sat','Saturday'],['sun','Sunday']];
    return rows.map(([key,label]) => {
      const range = hours[key];
      const value = Array.isArray(range) && range.length >= 2 ? `${formatHour(range[0])}–${formatHour(range[1])}` : 'Closed';
      return `<div><span>${label}</span><strong>${escapeHTML(value)}</strong></div>`;
    }).join('');
  };

  const toast = $('.toast');
  const showToast = message => {
    if (!toast) return;
    toast.textContent = message; toast.classList.add('show'); clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove('show'), 3500);
  };

  const headerLogo = $('.brand img');
  const setLogoState = ready => {
    document.documentElement.classList.remove('logo-ready', 'logo-missing');
    document.documentElement.classList.add(ready ? 'logo-ready' : 'logo-missing');
  };
  if (headerLogo?.complete) setLogoState(headerLogo.naturalWidth > 0);
  else { headerLogo?.addEventListener('load', () => setLogoState(true)); headerLogo?.addEventListener('error', () => setLogoState(false)); }

  const year = $('#year'); if (year) year.textContent = new Date().getFullYear();

  (async () => {
    const grid = $('#social-media-grid'), links = $('#social-media-links');
    // Load public shop details even when this page has no video feed.
    try {
      const { data, error } = await window.GotCrackedSupabaseResilience.run('public-media', () => window.supabaseClient.functions.invoke('public-media', { method: 'GET' }));
      if (error) throw error;
      const posts = data?.posts || [];
      if (grid) grid.innerHTML = posts.length ? posts.slice(0, 6).map(post => { const thumbnail = safePublicUrl(post.thumbnail_url); return `<a class="media-card" href="${safePublicUrl(post.public_url)}" target="_blank" rel="noopener noreferrer"><div class="media-thumb">${thumbnail !== '#' ? `<img src="${escapeHTML(thumbnail)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</div><div><small>${escapeHTML(post.platform)}</small><h3>${escapeHTML(post.title || 'Watch on ' + post.platform)}</h3></div></a>`; }).join('') : '<article class="media-placeholder">New repair videos are coming soon. Follow GotCracked for repair tips and service updates.</article>';
      const socialMarkup = socialLinksMarkup(data?.settings || {});
      if (links) { links.innerHTML = socialMarkup; links.hidden = !socialMarkup; }
      const footerLinks = $('#footer-social-links');
      if (footerLinks) { footerLinks.innerHTML = socialMarkup; footerLinks.hidden = !socialMarkup; }
      const hours = $('#store-hours');
      const hoursMarkup = storeHoursMarkup(data?.settings?.store_hours);
      if (hours && hoursMarkup) hours.innerHTML = hoursMarkup;
      document.documentElement.dataset.gcMailInAvailable = data?.settings?.accepts_mail_in_repairs === false ? 'false' : 'true';
    } catch { if (grid) grid.innerHTML = '<article class="media-placeholder">Visit our social channels for the latest GotCracked repairs and tips.</article>'; }
  })();

  const dateInput = $('[name="date"]');
  if (dateInput) dateInput.min = localDateISO(new Date());

  const menu = $('.menu-button'), nav = $('#site-nav');
  function setMenu(open) {
    if (!menu || !nav) return;
    const shouldOpen = Boolean(open) && window.matchMedia('(max-width: 980px)').matches;
    nav.classList.toggle('open', shouldOpen);
    menu.setAttribute('aria-expanded', String(shouldOpen));
    menu.setAttribute('aria-label', shouldOpen ? 'Close Menu' : 'Open Menu');
    document.body.classList.toggle('nav-open', shouldOpen);
  }
  menu?.addEventListener('click', () => setMenu(!nav?.classList.contains('open')));
  $$('#site-nav a').forEach(link => link.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', event => {
    if (!nav?.classList.contains('open')) return;
    if (event.key === 'Escape') {
      setMenu(false);
      menu.focus();
      return;
    }
    if (event.key !== 'Tab') return;
    const links = nav.querySelectorAll('a[href]');
    if (!links.length) return;
    if (event.target === menu && !event.shiftKey) {
      event.preventDefault();
      links[0].focus();
    } else if (event.target === (event.shiftKey ? links[0] : links[links.length - 1])) {
      event.preventDefault();
      setMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('click', event => { if (nav?.classList.contains('open') && event.target instanceof Element && !event.target.closest('.site-header')) setMenu(false); });
  window.addEventListener('resize', () => { if (!window.matchMedia('(max-width: 980px)').matches) setMenu(false); });

  const revealItems = $$('.reveal');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || !('IntersectionObserver' in window)) {
    revealItems.forEach(element => element.classList.add('visible'));
    document.documentElement.classList.add('gc-motion-reduced');
  } else {
    document.documentElement.classList.add('gc-motion-ready');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    revealItems.forEach(element => {
      const bounds = element.getBoundingClientRect();
      if (bounds.top < window.innerHeight * .94 && bounds.bottom > 0) element.classList.add('visible');
      else observer.observe(element);
    });
  }

  $$('.accordion details').forEach(detail => detail.addEventListener('toggle', () => { if (detail.open) $$('.accordion details').filter(item => item !== detail).forEach(item => { item.open = false; }); }));

  const bookingForm = $('#booking-form');
  if (bookingForm) {
    const fieldError = field => field.closest('label')?.querySelector('.field-error') || (field.name === 'consent' ? $('.consent-error') : null);
    $$('input,select,textarea', bookingForm).forEach(field => {
      const error = fieldError(field); if (!error) return;
      if (!error.id) error.id = `request-error-${field.name}`;
      const describedBy = new Set((field.getAttribute?.('aria-describedby') || '').split(/\s+/).filter(Boolean));
      describedBy.add(error.id); field.setAttribute?.('aria-describedby', [...describedBy].join(' '));
    });
    let clientRequestId = crypto.randomUUID();
    bookingForm.elements.formStartedAt.value = String(Date.now());
    const serviceMode = bookingForm.elements.serviceMode;
    const walkInFields = $('[data-walk-in-fields]', bookingForm), mailInFields = $('[data-mail-in-fields]', bookingForm);
    const updateServiceMode = () => {
      const mailIn = serviceMode.value === 'mail_in', quote = serviceMode.value === 'quote';
      const visit = serviceMode.value === 'walk_in';
      const pickup = serviceMode.value === 'pickup', authorization = serviceMode.value === 'authorization';
      if (walkInFields) walkInFields.hidden = !visit;
      if (mailInFields) mailInFields.hidden = !mailIn;
      ['date','time'].forEach(name => { const field = bookingForm.elements[name]; if (!field) return; field.required = visit; field.disabled = !visit; field.setCustomValidity?.(''); if (!visit) field.value = ''; });
      ['address1','city','state','postalCode'].forEach(name => { if (bookingForm.elements[name]) bookingForm.elements[name].required = mailIn; });
      const title = $('#step-three-title'); if (title) title.textContent = pickup ? 'Plan Your Pickup' : authorization ? 'Review and Sign' : mailIn ? 'Where Should We Return It?' : quote ? 'Send Your Estimate Request' : 'When Works Best?';
      const label = $('[data-submit-label]'); if (label) label.textContent = pickup ? 'Request My Pickup' : authorization ? 'Submit My Authorization' : mailIn ? 'Request Mail-In Approval' : quote ? 'Request My Estimate' : 'Request My Appointment';
    };
    const requestParams = new URLSearchParams(window.location.search);
    if (serviceMode.tagName === 'SELECT' && ['mail_in','walk_in','quote'].includes(requestParams.get('mode'))) serviceMode.value = requestParams.get('mode');
    const requestedService = requestParams.get('service');
    if (requestedService && bookingForm.elements.issue) bookingForm.elements.issue.value = requestedService;
    const requestedDevice = requestParams.get('device');
    if (requestedDevice && bookingForm.elements.deviceType && [...bookingForm.elements.deviceType.options].some(option => option.value === requestedDevice)) bookingForm.elements.deviceType.value = requestedDevice;
    serviceMode?.addEventListener('change', updateServiceMode); updateServiceMode();

    const updateReview = () => {
      const review = $('#request-review'); if (!review) return;
      const values = { ...Object.fromEntries(new FormData(bookingForm)), ...window.GotCrackedCustomerDeviceCatalog?.deviceFields?.(bookingForm) };
      const modes = { quote:'Estimate Only', walk_in:'Appointment Request', mail_in:'Mail-In Request', pickup:'Student Pickup Request', authorization:'Device Evaluation Authorization' };
      const rows = { Request:modes[values.serviceMode] || 'Repair Request', Device:[values.deviceType, values.model].filter(Boolean).join(' · '), Issue:values.issue, Name:[values.firstName,values.lastName].filter(Boolean).join(' '), Email:values.email, Phone:values.phone };
      if (values.timing) rows.Deadline = values.timing;
      if (values.serviceMode === 'walk_in') rows.Visit = [values.date,values.time].filter(Boolean).join(' · ') || 'Choose a Day and Time';
      if (values.serviceMode === 'pickup') rows.Pickup = [values.school,values.pickupLocation,values.pickupAvailability].filter(Boolean).join(' · ');
      review.replaceChildren();
      for (const [label,value] of Object.entries(rows)) { const dt=document.createElement('dt'), dd=document.createElement('dd'); dt.textContent=label; dd.textContent=value || '—'; review.append(dt,dd); }
    };
    bookingForm.addEventListener('input', updateReview);
    bookingForm.addEventListener('change', updateReview);
    let currentStep = 1;
    const showStep = step => {
      currentStep = Math.min(3, Math.max(1, step));
      if (currentStep === 3) updateReview();
      $$('.form-step', bookingForm).forEach(element => element.classList.toggle('active', Number(element.dataset.step) === currentStep));
      $$('.form-progress span', bookingForm).forEach((element, index) => element.classList.toggle('active', index < currentStep));
      const heading = $(`.form-step[data-step="${currentStep}"] h3`, bookingForm);
      heading?.setAttribute?.('tabindex','-1'); heading?.focus?.({preventScroll:true});
      $(`.form-step[data-step="${currentStep}"]`, bookingForm)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    };
    const validateStep = step => {
      let valid = true;
      $$(`[data-step="${step}"] [required]`, bookingForm).forEach(field => {
        const ok = field.disabled || (field.type === 'checkbox' ? field.checked : field.checkValidity());
        field.setAttribute?.('aria-invalid', String(!ok));
        field.classList.toggle('invalid', !ok);
        const error = fieldError(field);
        if (error) error.textContent = ok ? '' : (field.type === 'email' ? 'Enter a valid email address.' : 'This field is required.');
        if (!ok) valid = false;
      });
      if (!valid) {
        if (currentStep !== step) showStep(step);
        const invalid = $(`[data-step="${step}"] .invalid`, bookingForm);
        invalid?.focus({ preventScroll: true });
        invalid?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
      }
      return valid;
    };
    $$('.form-next').forEach(button => button.addEventListener('click', () => { if (validateStep(currentStep)) showStep(currentStep + 1); }));
    $$('.button-back').forEach(button => button.addEventListener('click', () => showStep(currentStep - 1)));
    bookingForm.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = bookingForm.querySelector('[type="submit"]'); if (!submit) return;
      if (submit.disabled) return;
      // Enter on an earlier step advances the form; it must never submit hidden steps.
      if (currentStep < 3) {
        if (validateStep(currentStep)) showStep(currentStep + 1);
        return;
      }
      for (const step of [1, 2, 3]) if (!validateStep(step)) return;
      if (window.GotCrackedAuthorization && !window.GotCrackedAuthorization.validate()) return;
      const submitError = $('.request-submit-error', bookingForm);
      if (submitError) submitError.textContent = '';
      const submitMarkup = submit.innerHTML;
      submit.disabled = true; submit.textContent = 'Sending Request…';
      try {
        if (!window.supabaseClient?.functions) throw new Error('The request service is temporarily unavailable. Please try again.');
        const payload = { ...Object.fromEntries(new FormData(bookingForm)), ...window.GotCrackedCustomerDeviceCatalog?.deviceFields?.(bookingForm), clientRequestId };
        const { data, error } = await window.supabaseClient.functions.invoke('public-intake', { body: payload });
        if (error || !data?.reference) throw new Error(await intakeFailure(error, data));
        const requestNumber = $('#request-number'); if (requestNumber) requestNumber.textContent = data.reference;
        $$('.form-step, .form-progress', bookingForm).forEach(element => { element.style.display = 'none'; });
        const success = $('.form-success', bookingForm);
        success?.classList.add('active'); success?.setAttribute?.('tabindex','-1'); success?.focus?.({preventScroll:true});
        window.GotCrackedAuthorization?.receipt(data, payload);
        showToast(serviceMode.value === 'mail_in' ? 'Your mail-in request is awaiting approval. Do not ship yet.' : 'Your request is with the GotCracked team. We will contact you with next steps.');
      } catch (error) { const message = error?.message || 'Unable to submit. Please contact the shop.'; if (submitError) submitError.textContent = message; showToast(message); }
      finally { submit.disabled = false; submit.innerHTML = submitMarkup; }
    });
    $('#new-request')?.addEventListener('click', () => { bookingForm.reset(); clientRequestId = crypto.randomUUID(); bookingForm.elements.formStartedAt.value = String(Date.now()); updateServiceMode(); $$('.invalid', bookingForm).forEach(field => field.classList.remove('invalid')); $$('[aria-invalid]', bookingForm).forEach(field => field.removeAttribute?.('aria-invalid')); $$('.field-error', bookingForm).forEach(error => { error.textContent = ''; }); const submitError = $('.request-submit-error', bookingForm); if (submitError) submitError.textContent = ''; $('.form-success')?.classList.remove('active'); $$('.form-step, .form-progress', bookingForm).forEach(element => { element.style.display = ''; }); showStep(1); });
  }

  const appointmentForm = $('#appointment-form');
  if (appointmentForm) {
    const clientRequestId = crypto.randomUUID();
    appointmentForm.elements.formStartedAt.value = String(Date.now());
    appointmentForm.addEventListener('submit', async event => {
      event.preventDefault();
      const button = appointmentForm.querySelector('[type="submit"]'), errorOutput = $('.request-submit-error', appointmentForm);
      if (button.disabled) return;
      if (!appointmentForm.checkValidity()) { appointmentForm.reportValidity(); return; }
      const buttonMarkup = button.innerHTML;
      button.disabled = true; button.textContent = 'Sending Request…'; if (errorOutput) errorOutput.textContent = '';
      try {
        const fields = Object.fromEntries(new FormData(appointmentForm));
        const payload = { companyWebsite:fields.companyWebsite, formStartedAt:fields.formStartedAt, clientRequestId, serviceMode:'walk_in', deviceType:'Other device', model:fields.device || 'Device not specified', ...window.GotCrackedCustomerDeviceCatalog?.deviceFields?.(appointmentForm), issue:fields.service, firstName:fields.firstName.trim(), lastName:fields.lastName.trim(), email:fields.email, phone:fields.phone, preferredContact:fields.preferredContact, timing:fields.timing, date:fields.date, time:fields.time, consent:fields.consent };
        const { data, error } = await window.supabaseClient.functions.invoke('public-intake', { body:payload });
        if (error || !data?.reference) throw new Error(await intakeFailure(error, data));
        $('#appointment-reference').textContent = data.reference;
        const guidance = $('#appointment-guidance');
        if (guidance) {
          guidance.textContent = data.timingGuidance || 'Your requested window is recorded, but it is not held until the GotCracked team confirms it.';
          guidance.hidden = false;
        }
        $('.form-step', appointmentForm).style.display = 'none';
        const success = $('.form-success', appointmentForm);
        success.classList.add('active'); success.setAttribute?.('tabindex','-1'); success.focus?.({preventScroll:true});
      } catch (error) { if (errorOutput) errorOutput.textContent = error.message || 'Unable to request the appointment.'; }
      finally { button.disabled = false; button.innerHTML = buttonMarkup; }
    });
  }

  const tracker = $('#tracker-dialog'), trackerForm = $('#tracker-form'), trackerResult = $('.tracker-result');
  const resetTracker = () => { trackerForm?.reset(); trackerForm?.classList.remove('hidden'); trackerResult?.classList.remove('active'); const error = $('.tracker-error'); if (error) error.textContent = ''; };
  const openTracker = () => { setMenu(false); window.location.href = 'account.html'; };
  $$('[data-open-tracker]').forEach(button => button.addEventListener('click', openTracker));
  $('[data-close-dialog]')?.addEventListener('click', () => tracker?.close());
  tracker?.addEventListener('close', () => { document.body.classList.remove('dialog-open'); resetTracker(); });
  tracker?.addEventListener('click', event => { if (event.target === tracker) tracker.close(); });

  const TRACKING_STAGES = ['awaiting_repair','diagnostic_in_progress','repair_in_progress','quality_inspection','repaired','sale_complete'];
  const LABELS = { checked_in:'Checked In',in_diagnosis:'In Diagnosis',awaiting_approval:'Awaiting Approval',waiting_on_parts:'Waiting on Parts',in_repair:'In Repair',ready_for_pickup:'Ready for Pickup',completed:'Sale Complete',awaiting_repair:'Awaiting Repair',need_to_order_parts:'Need to Order Parts',awaiting_parts:'Awaiting Parts',diagnostic_in_progress:'Diagnostic in Progress',repair_in_progress:'Repair in Progress',quality_inspection:'Quality Inspection',awaiting_callback:'Awaiting Callback',repaired:'Repaired – Ready for Pickup',sale_complete:'Sale Complete',abandoned:'Abandoned',unrepairable:'Unrepairable',customer_declined:'Customer Declined',cancelled:'Cancelled' };
  const SHIPPING_LABELS = { awaiting_inbound:'Awaiting Your Inbound Package',inbound_in_transit:'Inbound Package in Transit',received:'Package Received at GotCracked',return_label_ready:'Return Label Prepared',outbound_in_transit:'Repaired Device Is on the Way',delivered:'Return Package Delivered',shipping_issue:'Shipping Needs Attention' };
  const trackingUrl = (carrier, tracking) => { const encoded = encodeURIComponent(tracking || ''); if (/ups/i.test(carrier || '')) return `https://www.ups.com/track?tracknum=${encoded}`; if (/fedex/i.test(carrier || '')) return `https://www.fedex.com/fedextrack/?trknbr=${encoded}`; return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encoded}`; };
  const renderTrackingStatus = repair => {
    const fallbackStage = { checked_in:0,in_diagnosis:1,awaiting_approval:1,waiting_on_parts:1,in_repair:2,ready_for_pickup:4,need_to_order_parts:1,awaiting_parts:1,awaiting_callback:1,abandoned:4,unrepairable:0,customer_declined:0,cancelled:0 };
    const current = TRACKING_STAGES.includes(repair.status) ? TRACKING_STAGES.indexOf(repair.status) : (fallbackStage[repair.status] ?? 0);
    const statusPill = $('.status-pill'); if (statusPill) statusPill.textContent = LABELS[repair.status] || repair.status || 'Repair Update';
    const deviceName = $('.tracker-device strong'); if (deviceName) deviceName.textContent = [repair.device?.manufacturer, repair.device?.model].filter(Boolean).join(' ') || 'Device Repair';
    const updated = $('.tracker-device small'); if (updated) updated.textContent = `Last Updated ${formatUpdatedAt(repair.updatedAt)}`;
    const timeline = $('.tracker-timeline'); if (timeline) timeline.innerHTML = TRACKING_STAGES.map((stage,index) => `<li class="${index < current ? 'complete' : index === current ? 'current' : ''}">${LABELS[stage]}</li>`).join('');
    const shipping = $('.tracker-shipping');
    if (shipping) {
      if (repair.intakeMethod === 'mail_in') {
        const label = SHIPPING_LABELS[repair.shippingStatus] || 'Mail-In Repair'; const carrier = escapeHTML(repair.outboundCarrier || 'Carrier Pending'); const tracking = escapeHTML(repair.outboundTracking || 'Tracking Pending');
        shipping.innerHTML = `<strong>${escapeHTML(label)}</strong><span>${carrier} · ${tracking}</span>${repair.outboundTracking ? `<a href="${trackingUrl(repair.outboundCarrier, repair.outboundTracking)}" target="_blank" rel="noopener">Track Return Package ↗</a>` : ''}`; shipping.hidden = false;
      } else { shipping.hidden = true; shipping.innerHTML = ''; }
    }
    const note = $('.tracker-demo-note'); if (note) { note.textContent = repair.publicNotes || 'For questions about this repair, contact the GotCracked shop.'; note.style.display = ''; }
  };
  trackerForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const ticket = $('[name="ticket"]', tracker)?.value.trim() || '', phone = $('[name="trackerPhone"]', tracker)?.value.trim() || '', button = trackerForm.querySelector('[type="submit"]'), errorText = $('.tracker-error');
    if (!ticket || phone.replace(/\D/g, '').length < 7) { if (errorText) errorText.textContent = 'Enter a ticket number and valid phone number.'; return; }
    button.disabled = true; button.textContent = 'Finding Repair…'; if (errorText) errorText.textContent = '';
    try { const { data, error } = await window.supabaseClient.functions.invoke('track-repair', { body: { ticket, phone } }); if (error || !data?.ticket) throw new Error(data?.error || 'We could not match that ticket and phone number.'); const trackedTicket = $('#tracked-ticket'); if (trackedTicket) trackedTicket.textContent = data.ticket; renderTrackingStatus(data); trackerForm.classList.add('hidden'); trackerResult?.classList.add('active'); }
    catch (error) { if (errorText) errorText.textContent = error?.message || 'Unable to find that repair.'; }
    finally { button.disabled = false; button.innerHTML = 'Find My Repair →'; }
  });
  $('#track-another')?.addEventListener('click', resetTracker);
})();


