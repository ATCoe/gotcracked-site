(() => {
  'use strict';

  const config = window.GOTCRACKED_KIOSK_CONFIG || {};
  const debugMode = new URLSearchParams(window.location.search).has('debug');
  const steps = ['mode', 'customer', 'device', 'details', 'done'];
  const deviceOptions = ['Phone','Tablet','Laptop','Desktop','Console','Other'];
  const brandOptions = {Phone:['Apple','Samsung','Google','Motorola','OnePlus','Nothing','Sony'],Tablet:['Apple','Samsung','Amazon','Lenovo','Microsoft','Google','ONN'],Laptop:['Apple','Dell','HP','Lenovo','ASUS','Acer','Microsoft','MSI'],Desktop:['Custom PC','Dell','HP','Lenovo','Apple','ASUS','Acer'],Console:['Sony','Microsoft','Nintendo'],Other:[]};
  const repairOptions = {
    Phone:['Screen Repair','Battery Repair','Charging Port Repair','Back Glass Repair','Camera Repair','Speaker Repair','Phone Cleaning','Data Recovery','Diagnostics'],
    Tablet:['Screen Repair','Battery Repair','Charging Port Repair','Data Recovery','Diagnostics'],
    Laptop:['Screen Repair','Battery Repair','Charging Port Repair','Keyboard Repair','Computer Tune-Up','Virus Removal','Data Recovery','Diagnostics'],
    Desktop:['Computer Tune-Up','Virus Removal','Power Issue','Upgrade','Data Recovery','Diagnostics'],
    Console:['HDMI Port Repair','Charging Port Repair','Joystick Drift Repair','Game Console Cleaning','Disc Reader Repair','Diagnostics'],
    Other:['Diagnostics','Other Repair']
  };
  let deviceCatalog = window.GOTCRACKED_KIOSK_MODELS || [];

  const state = {
    step: 'mode', mode: '', name: '', phone: '', email: '', device: '', service: '', notes: '', consent: false,
    category: 'Phone', brand: '', model: '', customBrand: '', customModel: '', preferredContact: 'Text', appointment: '', receipt: null, systemState: 'ready', handoffReturnStep: 'mode', clientRequestId: null, submittedPayload: null
  };

  let checkInGeneration = 0, checkInPending = false;

  const $ = (selector) => document.querySelector(selector);
  const screenView = $('#screenView');
  const liveRegion = $('#liveRegion');
  const dialog = $('#staffDialog');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const demoMode = new URLSearchParams(window.location.search).get('demo') === '1';

  function announce(message) {
    liveRegion.textContent = '';
    window.setTimeout(() => { liveRegion.textContent = message; }, 20);
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  }

  function icon(name) {
    const icons = {
      calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4v3M19 4v3M4 9h16M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M8 13h2M14 13h2M8 17h2M14 17h2"/></svg>',
      walk: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2.4"/><path d="m9 22 1.2-7 1.8-2 2.3 2.3 1.1 6.7M10.3 13 7 10.5 5 14M11.7 13l3.5-3.2 3.2 2.1"/></svg>',
      arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M14 6l6 6-6 6"/></svg>',
      check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.2 4.2L19 6.5"/></svg>',
      shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 20 6v5.4c0 4.7-3.1 7.8-8 9.6-4.9-1.8-8-4.9-8-9.6V6z"/><path d="m8.5 12 2.2 2.2 4.8-4.8"/></svg>',
      back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 6l-6 6 6 6"/></svg>',
      phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5 9 3l2 5-2.2 1.6a14 14 0 0 0 5.1 5.1l1.6-2.2 5 2-.5 2.5a3 3 0 0 1-3.3 2.4C10 18.5 5.5 14 4.6 6.8A3 3 0 0 1 6.5 3.5Z"/></svg>'
    };
    return icons[name] || '';
  }

  function updateProgress() {
    document.querySelectorAll('[data-progress]').forEach((item) => {
      const index = steps.indexOf(item.dataset.progress);
      const current = steps.indexOf(state.step);
      item.classList.toggle('is-current', item.dataset.progress === state.step);
      item.classList.toggle('is-complete', index < current);
    });
  }

  function setHeading(kicker, title) {
    $('#stepKicker').textContent = kicker;
    $('#screenTitle').textContent = title;
  }

  function focusMain() {
    updateProgress();
    $('#kiosk-main').focus({ preventScroll: true });
    const first = screenView.querySelector('button, input, textarea, select');
    if (first) window.setTimeout(() => first.focus(), reducedMotion.matches ? 0 : 120);
  }

  function renderMode() {
    setHeading('STEP 1 OF 4', 'How Can We Help Today?');
    screenView.innerHTML = `
      <p class="screen-intro">Choose the option that best matches your visit. You can always ask a team member for help.</p>
      <div class="choice-grid mode-grid">
        <button class="choice-card" type="button" data-mode="appointment">
          <span class="choice-icon">${icon('calendar')}</span><span class="choice-copy"><strong>I have an appointment</strong><small>Check in for a scheduled repair or drop-off.</small></span><span class="choice-arrow">${icon('arrow')}</span>
        </button>
        <button class="choice-card" type="button" data-mode="walk-in">
          <span class="choice-icon">${icon('walk')}</span><span class="choice-copy"><strong>I’m Dropping Off A Device</strong><small>Tell us what you need and we’ll add you to the queue.</small></span><span class="choice-arrow">${icon('arrow')}</span>
        </button>
      </div>
      <div class="assurance-strip"><span class="assurance-icon">${icon('shield')}</span><span><strong>Your information stays private.</strong> We only use it to manage this repair.</span></div>`;
    screenView.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => {
      state.mode = button.dataset.mode;
      state.step = 'customer';
      announce(state.mode === 'appointment' ? 'Appointment selected.' : 'Walk-in selected.');
      render();
    }));
  }

  function renderCustomer() {
    setHeading('STEP 2 OF 4', 'Your Contact Details');
    screenView.innerHTML = `<p class="screen-intro">Your name and phone number are all we need to begin.</p><form class="kiosk-form" id="customerForm" novalidate autocomplete="off"><div class="form-grid">
      <label class="field"><span>Full Name</span><input name="name" autocomplete="off" maxlength="160" required value="${escapeHtml(state.name)}" /></label>
      <label class="field"><span>Phone Number</span><input name="phone" type="tel" inputmode="tel" autocomplete="off" maxlength="40" required value="${escapeHtml(state.phone)}" /></label>
      <label class="field"><span>Preferred Contact</span><select name="preferredContact">${['Text','Call','Email'].map(value=>'<option value="'+value+'" '+(state.preferredContact===value?'selected':'')+'>'+({Text:'Text Message',Call:'Phone Call',Email:'Email'}[value])+'</option>').join('')}</select></label>
      <label class="field"><span>Email <small>(Optional Unless You Choose Email)</small></span><input name="email" autocomplete="off" inputmode="email" type="email" maxlength="160" value="${escapeHtml(state.email)}" /></label>
      </div>${state.mode==='appointment'?'<label class="field"><span>Appointment Reference (Optional)</span><input name="appointment" maxlength="80" value="'+escapeHtml(state.appointment)+'" /></label>':''}
      <div class="form-actions"><button class="button button-secondary" type="button" data-back>Back</button><button class="button button-primary" type="submit">Continue</button></div></form>`;
    const form=$('#customerForm');
    form.addEventListener('input',event=>{if(event.target.name in state)state[event.target.name]=event.target.value;});
    form.addEventListener('change',event=>{if(event.target.name in state)state[event.target.name]=event.target.value;form.elements.email.required=state.preferredContact==='Email';});
    form.elements.email.required=state.preferredContact==='Email';
    form.addEventListener('submit',event=>{
      event.preventDefault();for(const name of ['name','phone','email','appointment','preferredContact'])if(form.elements[name])state[name]=form.elements[name].value.trim();
      const digits=state.phone.replace(/\D/g,'');
      if(!state.name||digits.length<7||digits.length>15)return showInlineError('Enter your name and a valid phone number.');
      if((state.email||state.preferredContact==='Email')&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.email))return showInlineError('Enter a valid email address, or choose Text Message or Phone Call.');
      state.step='device';render();
    });bindBack();
  }

  function optionList(values,selected,prompt){return '<option value="">'+prompt+'</option>'+values.map(value=>'<option value="'+escapeHtml(value)+'" '+(value===selected?'selected':'')+'>'+escapeHtml(value)+'</option>').join('');}
  function renderDevice() {
    setHeading('STEP 3 OF 4', 'Your Device & Repair');
    const brands=[...new Set([...(brandOptions[state.category]||[]),...deviceCatalog.filter(row=>row.category===state.category).map(row=>row.brand).filter(Boolean)])];
    const models=[...new Set(deviceCatalog.filter(row=>row.category===state.category&&row.brand===state.brand).map(row=>row.name))];
    screenView.innerHTML=`<p class="screen-intro">Choose from the dropdowns. If you are unsure, choose Not Listed / Not Sure.</p><form class="kiosk-form" id="deviceForm" novalidate><div class="form-grid">
      <label class="field"><span>Device Type</span><select name="category" required>${optionList(deviceOptions,state.category,'Choose Device Type')}</select></label>
      <label class="field"><span>Brand</span><select name="brand" required>${optionList([...brands,'Not Listed / Not Sure'],state.brand,'Choose Brand')}</select></label>
      ${state.brand==='Not Listed / Not Sure'?'<label class="field"><span>Other Brand (Optional)</span><input name="customBrand" maxlength="80" value="'+escapeHtml(state.customBrand)+'" /></label>':''}
      <label class="field"><span>Model</span><select name="model" required>${optionList([...models,'Not Listed / Not Sure'],state.model,'Choose Model')}</select></label>
      ${state.model==='Not Listed / Not Sure'?'<label class="field"><span>Other Model (Optional)</span><input name="customModel" maxlength="120" value="'+escapeHtml(state.customModel)+'" /></label>':''}
      <label class="field"><span>Repair Needed</span><select name="service" required>${optionList([...(repairOptions[state.category]||repairOptions.Other),'Not Sure / Ask Our Team'],state.service,'Choose Repair')}</select></label>
      </div><div class="form-actions"><button class="button button-secondary" type="button" data-back>Back</button><button class="button button-primary" type="submit">Continue</button></div></form>`;
    const form=$('#deviceForm');
    form.addEventListener('input',event=>{if(event.target.name in state)state[event.target.name]=event.target.value;});
    form.addEventListener('change',event=>{const name=event.target.name;state[name]=event.target.value;if(name==='category'){state.brand='';state.model='';state.customBrand='';state.customModel='';state.service='';renderDevice();}else if(name==='brand'){state.model='';state.customModel='';state.customBrand='';renderDevice();}else if(name==='model')renderDevice();});
    form.addEventListener('submit',event=>{event.preventDefault();for(const name of ['category','brand','model','customBrand','customModel','service'])if(form.elements[name])state[name]=form.elements[name].value.trim();if(!state.category||!state.brand||!state.model||!state.service)return showInlineError('Choose Device Type, Brand, Model, and Repair Needed.');
      const brand=state.brand==='Not Listed / Not Sure'?state.customBrand:state.brand,model=state.model==='Not Listed / Not Sure'?(state.customModel||'Model Not Sure'):state.model;state.device=[brand,model].filter(Boolean).join(' ');state.step='details';render();});bindBack();
  }

  function renderDetails() {
    setHeading('STEP 4 OF 4', 'Ready To Check In');
    screenView.innerHTML=`<form class="kiosk-form" id="detailsForm" novalidate>
      <div class="review-card"><div><strong>${escapeHtml(state.name)}</strong><span>${escapeHtml(state.phone)} · ${escapeHtml(state.preferredContact)}</span></div><button type="button" class="text-button" data-edit-customer>Edit Contact</button></div>
      <div class="review-card"><div><strong>${escapeHtml(state.device)}</strong><span>${escapeHtml(state.service)}</span></div><button type="button" class="text-button" data-edit-device>Edit Device</button></div>
      <label class="field"><span>Anything Else? <small>(Optional)</small></span><textarea name="notes" maxlength="800" rows="3" placeholder="Tell us what happened or what you noticed.">${escapeHtml(state.notes)}</textarea></label>
      <p class="form-note">Choosing Check Me In sends these details to the GotCracked team and lets us contact you about this repair. Our team will confirm the repair and price with you.</p>
      <details class="privacy-details"><summary>Privacy Notice</summary><p>These details are used for your repair. This tablet clears the screen for the next customer after check-in.</p></details>
      <div class="form-actions"><button class="button button-secondary" type="button" data-back>Back</button><button class="button button-primary" type="submit">Check Me In</button></div></form>`;
    $('#detailsForm').addEventListener('input',event=>{if(event.target.name==='notes')state.notes=event.target.value;});
    $('#detailsForm').addEventListener('submit',event=>{event.preventDefault();state.notes=String(new FormData(event.currentTarget).get('notes')||'').trim();state.consent=true;submitCheckIn();});
    screenView.querySelector('[data-edit-device]').addEventListener('click',()=>{state.step='device';render();});screenView.querySelector('[data-edit-customer]').addEventListener('click',()=>{state.step='customer';render();});bindBack();
  }

  function renderDone() {
    setHeading('CHECK-IN COMPLETE', 'You’re in the queue');
    const receipt = state.receipt || { reference: 'GC-DEMO', eta: 'Staff will confirm' };
    screenView.innerHTML = `
      <div class="confirmation" role="status"><div class="success-orbit"><span>${icon('check')}</span></div><p class="confirmation-lead">Thanks, ${escapeHtml(state.name.split(' ')[0] || 'there')}.</p><p class="screen-intro">${receipt.demo ? 'Demo confirmation only. No request was sent.' : 'We’ve sent your request to the Blacksburg service desk. Keep this receipt for updates.'}</p>
        <div class="receipt-card"><div class="receipt-top"><span>QUEUE RECEIPT</span><strong>${escapeHtml(receipt.reference)}</strong></div><div class="receipt-main"><div><small>Repair</small><strong>${escapeHtml(state.service)}</strong></div><div><small>Next step</small><strong>${escapeHtml(receipt.eta)}</strong></div></div><div class="receipt-meta"><span>${escapeHtml(state.device)}</span><span>${state.mode === 'appointment' ? 'Appointment check-in' : 'Walk-in check-in'}</span></div></div>
        <div class="status-steps"><div class="status-step done"><span>${icon('check')}</span><span>Request received</span></div><div class="status-step current"><span>2</span><span>Technician review</span></div><div class="status-step"><span>3</span><span>Repair update</span></div></div>
        <div class="confirmation-actions"><button class="button button-primary" type="button" data-return>Return to start</button><button class="button button-secondary" type="button" data-staff>Talk to staff</button></div>
      </div>`;
    screenView.querySelector('[data-return]').addEventListener('click', reset); screenView.querySelector('[data-staff]').addEventListener('click', () => dialog.showModal());
  }

  function renderHandoff() {
    setHeading('STAFF ASSISTANCE', 'A Team Member Is Helping');
    screenView.innerHTML = `<div class="handoff-screen"><div class="handoff-icon">${icon('phone')}</div><h3>Review this check-in together.</h3><p class="screen-intro">Confirm the customer and repair details, then continue. Add any private staff notes in Portal after the request is received.</p><div class="handoff-summary"><div><small>Customer</small><strong>${escapeHtml(state.name || 'Not entered yet')}</strong><span>${state.phone ? escapeHtml(state.phone) + ' · ' + escapeHtml(state.email) : 'Details will appear after entry.'}</span></div><div><small>Repair</small><strong>${escapeHtml(state.service || 'Not selected yet')}</strong><span>${escapeHtml(state.device || 'Choose a device during check-in.')}</span></div></div><div class="form-actions"><button class="button button-secondary" type="button" data-back>Back to Check-In</button><button class="button button-primary" type="button" data-continue>Continue With Staff ${icon('arrow')}</button></div></div>`;
    const returnToCheckIn = () => { if (state.submittedPayload && ['timeout','error'].includes(state.systemState)) { renderSystemState(state.systemState); return; } state.step = state.handoffReturnStep || 'mode'; announce('Continue the check-in with staff.'); render(); };
    screenView.querySelector('[data-continue]').addEventListener('click', returnToCheckIn);
    screenView.querySelector('[data-back]').addEventListener('click', returnToCheckIn);
  }

  function render() {
    liveRegion.textContent='';
    if (state.step === 'mode') renderMode(); else if (state.step === 'customer') renderCustomer(); else if (state.step === 'device') renderDevice(); else if (state.step === 'details') renderDetails(); else if (state.step === 'done') renderDone(); else if (state.step === 'handoff') renderHandoff();
    updateProgress();
    if (state.step !== 'mode') focusMain();
  }

  function bindBack() {
    const back = screenView.querySelector('[data-back]');
    if (back) back.addEventListener('click', () => { const index = steps.indexOf(state.step); state.step = steps[Math.max(0, index - 1)]; render(); });
  }

  function showInlineError(message) {
    let error = screenView.querySelector('.inline-error');
    if (!error) { error = document.createElement('div'); error.className = 'inline-error'; error.setAttribute('role', 'alert'); screenView.prepend(error); }
    error.textContent = message; announce(message); error.focus();
  }

  function setConnection(label, kind) { const el = $('#connectionState'); el.textContent = label; el.dataset.state = kind || 'ready'; }

  async function intakePayload() {
    const names=state.name.split(/\s+/).filter(Boolean),firstName=names.shift()||'Customer',lastName=names.join(' ');
    const issue=[state.service,state.notes?'Customer notes: '+state.notes:'',state.appointment?'Appointment reference: '+state.appointment:''].filter(Boolean).join('\n\n');
    return {companyWebsite:'',formStartedAt:String(Date.now()-3000),clientRequestId:state.clientRequestId||(state.clientRequestId=crypto.randomUUID()),serviceMode:'drop_off',deviceType:state.category||state.device,model:state.device,repairType:state.service,issue,firstName,lastName,phone:state.phone,email:state.email,preferredContact:state.preferredContact||'Text',timing:'Customer is at the shop. Staff review is next.',consent:'on',source:'gotcracked-kiosk'};
  }

  async function createCheckIn(generation = checkInGeneration) {
    if (demoMode) { await new Promise((resolve) => window.setTimeout(resolve, 700)); return { reference: `GC-DEMO-${Math.floor(1000 + Math.random() * 8999)}`, eta: 'Staff will confirm', demo: true }; }
    if (!window.supabaseClient?.functions) throw new Error('The kiosk connection is not configured. Please ask a team member for help.');
    const body = state.submittedPayload || await intakePayload();
    if (generation !== checkInGeneration) throw Object.assign(new Error('Check-in restarted.'), { stale: true });
    state.submittedPayload = Object.freeze({ ...body });
    const timeoutMs = Math.max(1000, Math.min(30000, Number(config.requestTimeoutMs) || 9000));
    let timeoutHandle;
    const timeout = new Promise((_, reject) => {
      timeoutHandle = window.setTimeout(() => { const error = new Error('Check-in timed out.'); error.name = 'AbortError'; reject(error); }, timeoutMs);
    });
    let response;
    try { response = await Promise.race([window.supabaseClient.functions.invoke(config.intakeFunction || 'public-intake', { body }), timeout]); }
    finally { window.clearTimeout(timeoutHandle); }
    const { data, error } = response;
    if (error || !data?.reference) throw new Error(data?.error || error?.message || 'Unable to send this check-in.');
    return { reference: data.reference, eta: data.timingGuidance || 'Staff will confirm' };
  }

  async function submitCheckIn() {
    if (checkInPending) return;
    const generation = checkInGeneration; checkInPending = true;
    state.systemState = 'loading'; setConnection('Saving Check-In.', 'loading'); renderLoading();
    try {
      const receipt = await createCheckIn(generation); if (generation !== checkInGeneration) return;
      state.receipt = receipt; state.systemState = 'ready'; setConnection(receipt.demo ? 'Demo Ready' : 'Connected', 'ready'); state.step = 'done';
      announce(receipt.demo ? 'Demo check-in complete. No request was sent.' : 'Check-in complete. Your queue receipt is ready.'); render();
    } catch (error) {
      if (generation !== checkInGeneration) return;
      state.systemState = error && error.name === 'AbortError' ? 'timeout' : 'error';
      setConnection(state.systemState === 'timeout' ? 'Connection Timed Out' : 'Action Needed', state.systemState);
      renderSystemState(state.systemState);
    } finally { if (generation === checkInGeneration) checkInPending = false; }
  }

  function renderLoading() { setHeading('SAVING CHECK-IN', 'One Moment, Please'); screenView.innerHTML = `<div class="system-state"><div class="loader-ring" aria-hidden="true"></div><h3>Sending your details securely…</h3><p class="screen-intro">Please keep this screen open. This usually takes a few seconds.</p></div>`; }

  function renderSystemState(kind, message = '') { const timeout = kind === 'timeout'; setHeading(timeout ? 'CONNECTION TIMEOUT' : 'WE HIT A SNAG', timeout ? 'The Connection Is Taking Too Long' : 'Check-In Needs Review'); screenView.innerHTML = `<div class="system-state error-state"><div class="state-symbol">${timeout ? '↻' : '!'}</div><h3>${timeout ? 'Nothing was lost.' : 'Let’s try that again.'}</h3><p class="screen-intro">${escapeHtml(message || (timeout ? 'The service desk did not respond in time. Check your connection or ask a team member to help.' : 'We could not confirm this check-in. Your details are kept on this screen. Ask a team member to check for your request before restarting.'))}</p><div class="state-actions"><button class="button button-primary" type="button" data-retry>Try Again</button><button class="button button-secondary" type="button" data-staff>Get Staff Assistance</button></div></div>`; screenView.querySelector('[data-retry]').addEventListener('click', submitCheckIn); screenView.querySelector('[data-staff]').addEventListener('click', () => dialog.showModal()); announce(timeout ? 'Connection timed out. Nothing was lost.' : 'The check-in could not be confirmed.'); focusMain(); }

  function reset() {
    checkInGeneration++; checkInPending = false;
    Object.assign(state, { step: 'mode', mode: '', name: '', phone: '', email: '', device: '', service: '', notes: '', consent: false, appointment: '', receipt: null, systemState: 'ready', handoffReturnStep: 'mode', clientRequestId: null, submittedPayload: null });
    setConnection(demoMode ? 'Demo Ready' : 'Ready to Check In', 'ready'); render(); announce('Check-in restarted.');
  }

  function updateClock() { $('#currentTime').textContent = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date()); }

  $('#staffButton').addEventListener('click', () => dialog.showModal());
  $('#closeStaffButton').addEventListener('click', () => dialog.close());
  $('#resetButton').addEventListener('click', () => { dialog.close(); reset(); });
  $('#handoffButton').addEventListener('click', () => { dialog.close(); state.handoffReturnStep = state.step; state.step = 'handoff'; render(); announce('Staff assistance started.'); });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && dialog.open) dialog.close(); });
  if (debugMode) { $('#debugActions').hidden = false; $('#debugActions').querySelectorAll('[data-preview-state]').forEach((button) => button.addEventListener('click', () => { dialog.close(); state.step = 'details'; render(); window.setTimeout(() => renderSystemState(button.dataset.previewState), 0); })); }
  document.querySelector('.brand').addEventListener('click', (event) => { event.preventDefault(); if (state.step !== 'mode') reset(); });
  reducedMotion.addEventListener?.('change', () => document.documentElement.dataset.reducedMotion = String(reducedMotion.matches));
  document.documentElement.dataset.reducedMotion = String(reducedMotion.matches);
  setConnection(demoMode ? 'Demo ready' : (window.supabaseClient?.functions ? 'Ready to check in' : 'Connection needed'), window.supabaseClient?.functions || demoMode ? 'ready' : 'error');
  let lastActivity=Date.now(),successAt=0;
  const active=()=>{lastActivity=Date.now();};document.addEventListener('pointerdown',active);document.addEventListener('keydown',active);
  window.setInterval(()=>{if(state.step==='done'){if(!successAt)successAt=Date.now();if(Date.now()-successAt>20000){successAt=0;reset();}}else{successAt=0;if(state.step!=='mode'&&!checkInPending&&!state.submittedPayload&&Date.now()-lastActivity>180000)reset();}},1000);
  async function loadDeviceCatalog(){let timer;const controller=new AbortController();try{timer=window.setTimeout(()=>controller.abort(),5000);const client=window.supabaseClient;if(!client?.supabaseUrl||!client.supabaseKey)return;const response=await fetch(client.supabaseUrl+'/functions/v1/public-media?catalog=devices',{headers:{apikey:client.supabaseKey},signal:controller.signal});const data=await response.json();if(response.ok&&Array.isArray(data.models)&&data.models.length)deviceCatalog=data.models.filter(row=>row&&typeof row.name==='string'&&deviceOptions.includes(row.category));}catch{}finally{window.clearTimeout(timer);}}
  void loadDeviceCatalog();updateClock();window.setInterval(updateClock,30000);render();
})();

