(()=>{'use strict';
const API='/api/customer-account',SESSION_KEY='gc-customer-session-v1';const $=(s,c=document)=>c.querySelector(s),$$=(s,c=document)=>[...c.querySelectorAll(s)],esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]),money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format((Number(c)||0)/100),date=v=>{if(!v)return'—';const raw=String(v),d=/^\d{4}-\d{2}-\d{2}$/.test(raw)?new Date(`${raw}T12:00:00`):new Date(raw);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'})},dateTime=v=>{if(!v)return'—';const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})};
const AUTH=$('#account-auth'),DASH=$('#account-dashboard'),SIGNOUT=$('#account-signout'),LOOKUP=$('#lookup-step'),VERIFY=$('#verify-step'),DIALOG=$('#account-dialog'),DIALOG_CONTENT=$('#account-dialog-content'),TOAST=$('#account-toast');let legacyToken=localStorage.getItem(SESSION_KEY)||'',challengeId='',pendingIdentifier='',bundle=null,paymentReturnHandled=false,accountViewRevision=0,accountSessionClosing=false,authRequestRevision=0,profileRequestRevision=0;const RETURN_PARAMS=new URLSearchParams(location.search),PAYMENT_RETURN=RETURN_PARAMS.get('payment'),PAYMENT_RETURN_REPAIR=RETURN_PARAMS.get('repair');
const pendingAccountRequests=new Set();
const identifierInput=$('#customer-identifier');if(identifierInput){identifierInput.autocomplete='username';identifierInput.inputMode='text'}const accountHelpStyle=document.createElement('style');accountHelpStyle.textContent='.account-form-help{font-size:.76rem!important;color:#8297b0!important;margin:10px 0 0!important}.account-form-help a{color:#a9d0ff}';document.head.appendChild(accountHelpStyle);const resendHelp=$('#resend-code');if(resendHelp&&!$('.account-form-help',resendHelp.parentElement))resendHelp.insertAdjacentHTML('afterend','<p class="account-form-help">Codes expire after 10 minutes. If a code does not arrive, check your text messages or email spam folder, or <a href="mailto:hello@gotcracked.co?subject=Customer%20account%20help">Email GotCracked Support</a>.</p>');
const terminal=new Set(['sale_complete','completed','cancelled','abandoned']);
const readyOutcomes=new Set(['repaired','ready_for_pickup','customer_declined','unrepairable']);
const isClosedRepair=repair=>Boolean(repair.pickupAt)||terminal.has(repair.status);
const isReadyRepair=repair=>!isClosedRepair(repair)&&readyOutcomes.has(repair.status);
const humanLabel=(value,fallback='Not Recorded')=>String(value||'').trim().replaceAll('_',' ').replace(/\b[a-z]/g,letter=>letter.toUpperCase()).replace(/\b(Pos|Ach|Sms|Api)\b/g,word=>word.toUpperCase())||fallback;
const paymentMethodLabel=value=>({external_pos_card:'Card',external_pos_cash:'Cash',external_pos_other:'Other',cash:'Cash',card:'Card',split:'Split Payment',split_payment:'Split Payment',split_tender:'Split Payment',prepaid:'Prepaid',no_charge:'No Charge',warranty:'Warranty',online:'Online Payment'}[value]||humanLabel(value,'Payment'));
const shippingLabels={awaiting_inbound:'Awaiting Your Package',inbound_in_transit:'Inbound Package in Transit',received:'Package Received',return_label_ready:'Return Label Prepared',outbound_in_transit:'Return Package in Transit',delivered:'Return Package Delivered',shipping_issue:'Shipping Needs Attention'};const statusMap={checked_in:['Checked In',0,'We Have Your Device','Your repair is checked in and queued for the next step.'],awaiting_repair:['Checked In',0,'Your Repair Is in the Queue','We have everything needed to move your device into diagnosis or repair.'],awaiting_diagnostic:['Awaiting Diagnosis',0,'Diagnosis Is Next','Your device is queued for diagnostic work.'],in_diagnosis:['Being Diagnosed',1,'We’re Finding the Cause','A technician is evaluating the device before we recommend the repair path.'],diagnostic_in_progress:['Being Diagnosed',1,'We’re Finding the Cause','A technician is evaluating the device before we recommend the repair path.'],awaiting_approval:['Approval Needed',2,'We Need Your Decision','Review the estimate below. GotCracked will wait for your approval before continuing billable repair work.'],awaiting_customer:['We Need You',2,'A Customer Response Is Needed','GotCracked needs information or a decision from you before the repair can continue.'],need_to_order_parts:['Preparing Parts',2,'We’re Sourcing Your Part','The repair path is confirmed and we’re preparing the parts needed for the job.'],waiting_on_parts:['Waiting for Parts',2,'Your Part Is on the Way','There’s nothing you need to do right now. We’ll continue as soon as the needed part is available.'],awaiting_parts:['Waiting for Parts',2,'Your Part Is on the Way','There’s nothing you need to do right now. We’ll continue as soon as the needed part is available.'],in_repair:['Repair in Progress',3,'Your Repair Is Underway','A technician is actively working on your device.'],repair_in_progress:['Repair in Progress',3,'Your Repair Is Underway','A technician is actively working on your device.'],testing_in_progress:['Testing',4,'We’re Testing the Repair','The repair is being tested before it can move to final quality inspection.'],quality_inspection:['Final Quality Check',4,'Almost There','Your device is going through final testing and quality checks before pickup.'],repaired:['Ready for Pickup',5,'Your Device Is Ready','The repair passed our checks. Review any remaining balance and pickup details below.'],ready_for_pickup:['Ready for Pickup',5,'Your Device Is Ready','The repair passed our checks. Review any remaining balance and pickup details below.'],sale_complete:['Repair Complete',5,'You’re All Set','This repair is complete. Your receipt and warranty details stay saved in your GotCracked account.'],completed:['Repair Complete',5,'You’re All Set','This repair is complete. Your records remain available here.'],awaiting_callback:['We’ll Be in Touch',2,'A Callback Is Pending','GotCracked will contact you before the repair moves forward.'],customer_declined:['Repair Declined',5,'Arrange Device Pickup','You declined the repair estimate. Contact GotCracked to arrange collection and review any remaining balance.'],unrepairable:['Unable to Repair',5,'Arrange Device Pickup','The repair could not be completed. Contact GotCracked to arrange collection and discuss the available options.'],cancelled:['Cancelled',1,'This Repair Was Cancelled','This repair is no longer active.'],abandoned:['Closed',5,'This Repair Is Closed','This repair has been closed.']};
function statusInfo(r){return statusMap[r.status]||[humanLabel(r.status,'Repair Update'),1,'Your Repair Is Moving Forward','Open this repair anytime for the latest update.']}function deviceName(r){return [r.device?.manufacturer,r.device?.model].filter(Boolean).join(' ')||r.device?.category||'Device Repair'}function trackingUrl(carrier,tracking){const t=encodeURIComponent(tracking||'');if(/ups/i.test(carrier||''))return`https://www.ups.com/track?tracknum=${t}`;if(/fedex/i.test(carrier||''))return`https://www.fedex.com/fedextrack/?trknbr=${t}`;return`https://tools.usps.com/go/TrackConfirmAction?tLabels=${t}`}
function api(action,payload={}){
  if(accountSessionClosing&&action!=='logout')return Promise.reject(new Error('Finish Signing Out Before Starting Another Request.'));
  const pending=(async()=>{const headers={'Content-Type':'application/json'};if(legacyToken&&['profile','logout'].includes(action))headers['x-legacy-customer-session']=legacyToken;const res=await fetch(API,{method:'POST',credentials:'same-origin',headers,body:JSON.stringify({action,...payload})});const data=await res.json().catch(()=>({}));if(res.headers.get('X-GotCracked-Session-Migrated')==='1'||(res.ok&&action==='verify_code')){localStorage.removeItem(SESSION_KEY);legacyToken=''}if(!res.ok){const error=new Error(data?.error||'Unable to complete that request.');error.status=res.status;throw error}return data})();
  if(action!=='logout'){
    pendingAccountRequests.add(pending);
    void pending.then(()=>pendingAccountRequests.delete(pending),()=>pendingAccountRequests.delete(pending));
  }
  return pending;
}
function toast(message){if(!TOAST)return;TOAST.textContent=message;TOAST.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>TOAST.classList.remove('show'),3200)}function setStatus(form,message,error=true){const out=$('.account-form-status',form);if(out){out.textContent=message||'';out.style.color=error?'#f2b6b6':'#9ed6b1'}}function busy(button,on,label){if(!button)return;if(on){button.dataset.original=button.innerHTML;button.disabled=true;button.textContent=label||'Working…'}else{button.disabled=false;if(button.dataset.original)button.innerHTML=button.dataset.original;delete button.dataset.original}}
function showVerify(){const phone=!pendingIdentifier.includes('@'),channel=$('#verify-channel'),instructions=$('#verify-instructions');if(channel)channel.textContent=phone?'Check Your Text Messages':'Check Your Email';if(instructions)instructions.textContent=phone?'If a matching profile exists, enter the six-digit code sent by text message. It expires in 10 minutes.':'If a matching profile exists, enter the six-digit code sent by email. It expires in 10 minutes.';LOOKUP.hidden=true;VERIFY.hidden=false;setTimeout(()=>$('#customer-code')?.focus(),40)}function showLookup(focusIdentifier=true){authRequestRevision++;VERIFY.hidden=true;LOOKUP.hidden=false;challengeId='';$('#customer-code').value='';if(focusIdentifier)setTimeout(()=>$('#customer-identifier')?.focus(),40)}function showSessionAction(visible){SIGNOUT.hidden=!visible;const actions=$('#account-session-actions');if(actions)actions.hidden=!visible}function showAuth(){AUTH.hidden=false;DASH.hidden=true;showSessionAction(false)}function showDash(){AUTH.hidden=true;DASH.hidden=false;showSessionAction(true)}
function progress(stage){return`<div class="repair-progress" aria-label="Repair Progress">${[0,1,2,3,4,5].map(i=>`<span class="${i<=stage?'done':''}"></span>`).join('')}</div><div class="repair-stage-labels"><span>Checked In</span><span>Diagnosis</span><span>Approval</span><span>Repair</span><span>Quality</span><span>Ready</span></div>`}function warrantyMarkup(r){if(!r.warrantyExpiresAt)return'';const active=new Date(`${r.warrantyExpiresAt}T23:59:59`).getTime()>=Date.now();return`<div class="warranty-line"><strong>${active?'Warranty Active':'Warranty Record'}:</strong> ${active?`Covered Through ${esc(date(r.warrantyExpiresAt))}`:`Coverage Ended ${esc(date(r.warrantyExpiresAt))}`}</div>`}function shippingMarkup(r){if(r.intakeMethod!=='mail_in')return'';const label=shippingLabels[r.shippingStatus]||humanLabel(r.shippingStatus,'Mail-In Repair');const link=r.outboundTracking?` · <a href="${esc(trackingUrl(r.outboundCarrier,r.outboundTracking))}" target="_blank" rel="noopener">Track Package ↗</a>`:'';return`<div class="shipping-line"><strong>Mail-In:</strong> ${esc(label)}${r.outboundCarrier?` · ${esc(r.outboundCarrier)}`:''}${r.outboundTracking?` · ${esc(r.outboundTracking)}`:''}${link}</div>`}

const pendingEstimateDecisions = new Set();
function estimateMarkup(r) {
  if (r.status !== 'awaiting_approval' && !r.actions?.canApprove && !r.actions?.canDecline) return '';
  if (!r.estimateRevision) return '<section class="repair-estimate"><h4>Estimate Being Updated</h4><p>Refresh to see the latest estimate, or contact the shop before approving work.</p></section>';
  const items = Array.isArray(r.estimateItems) ? r.estimateItems : [];
  return `<section class="repair-estimate" aria-label="Estimate to Review"><h4>Review Your Repair Estimate</h4>${r.diagnosis ? `<p class="estimate-diagnosis">${esc(r.diagnosis)}</p>` : ''}${items.length ? `<ul class="estimate-items">${items.map(item => `<li><span>${esc(item.description || 'Repair service')}<small>Quantity: ${esc(item.quantity ?? 1)}</small></span><strong>${money(item.lineTotalCents)}</strong></li>`).join('')}</ul>` : ''}<dl class="estimate-totals"><div><dt>Subtotal</dt><dd>${money(r.estimateSubtotalCents ?? r.subtotalCents)}</dd></div><div><dt>Tax</dt><dd>${money(r.estimateTaxCents ?? r.taxCents)}</dd></div><div class="estimate-total"><dt>Estimate Total</dt><dd>${money(r.estimateCents)}</dd></div></dl><p class="estimate-consent">Approval authorizes the work and total shown here. Changes to the quoted work or price will require a new approval.</p></section>`;
}
function decisionStatus(ticketId, message) {
  const card = $$('.repair-card').find(el => el.dataset.ticketId === ticketId);
  const status = card && $('[data-estimate-status]', card);
  if (status) status.textContent = message;
}
async function recordEstimateDecision(action) {
  const viewRevision=accountViewRevision,current=()=>!accountSessionClosing&&viewRevision===accountViewRevision;
  if(!current())return;
  const ticketId = action.dataset.ticket;
  const repair = bundle?.repairs?.find(r => r.id === ticketId);
  if (!repair || pendingEstimateDecisions.has(ticketId)) return;
  const revision = action.dataset.estimateRevision;
  const approving = action.dataset.accountAction === 'approve';
  if (!revision || revision !== repair.estimateRevision) {
    await loadProfile({quiet:true});
    if(!current())return;
    decisionStatus(ticketId, 'The estimate changed. Review the refreshed estimate before making a decision.');
    return;
  }
  const prompt = approving
    ? `Approve the ${money(repair.estimateCents)} repair estimate for ${deviceName(repair)}? This authorizes the work shown in your estimate.`
    : `Decline the repair estimate for ${deviceName(repair)}? GotCracked will stop the approval workflow.`;
  if (!confirm(prompt)) return;
  pendingEstimateDecisions.add(ticketId);
  const buttons = $$('.repair-card').find(el => el.dataset.ticketId === ticketId)?.querySelectorAll('[data-account-action]') || [];
  buttons.forEach(button => { button.disabled = true; });
  decisionStatus(ticketId, approving ? 'Saving approval…' : 'Saving decision…');
  try {
    const data = await api(approving ? 'approve_estimate' : 'decline_estimate', {ticketId, estimateRevision:revision});
    if(!current())return;
    await loadProfile({quiet:true});
    if(!current())return;
    toast(data.message || 'Your estimate decision was saved.');
  } catch (error) {
    if(!current())return;
    if (error.status === 409) await loadProfile({quiet:true});
    else if (error.status === 401) await loadProfile({quiet:true});
    if(!current())return;
    decisionStatus(ticketId, error.message || 'Your decision could not be saved. Please try again.');
    toast(error.message || 'Your decision could not be saved.');
  } finally {
    pendingEstimateDecisions.delete(ticketId);
    if(current())buttons.forEach(button => { button.disabled = false; });
  }
}

function repairLineItemsMarkup(r){
  // A quote awaiting a decision already shows its saved revision above. Do not
  // present changing work-order lines as another approved estimate.
  if(r.actions?.canApprove||r.actions?.canDecline||r.status==='awaiting_approval')return '';
  const receiptLines=Array.isArray(r.receipt?.lineItems)?r.receipt.lineItems:[],current=Array.isArray(r.lineItems)?r.lineItems:[];
  const source=receiptLines.length?receiptLines.map(line=>({description:line.description,quantity:line.quantity,lineTotalCents:line.line_total_cents})):current;
  const lines=source.filter(line=>Number.isFinite(Number(line.quantity))&&Number(line.quantity)>0&&Number.isSafeInteger(Number(line.lineTotalCents)));
  if(!lines.length)return '';
  return '<details class="repair-line-details"><summary>Parts &amp; Services</summary><p>'+ (receiptLines.length?'From your saved receipt.':'Current repair line items. Amounts shown before tax; your repair total above includes recorded tax.')+'</p><ul>'+lines.map(line=>'<li><span>'+esc(line.description||'Repair Item')+'<small>Quantity: '+esc(line.quantity)+'</small></span><strong>'+money(line.lineTotalCents)+'</strong></li>').join('')+'</ul></details>';
}
function repairTimelineMarkup(r){
  const events=(Array.isArray(r.events)?r.events:[]).filter(event=>event&&Number.isFinite(new Date(event.createdAt).getTime()))
    .map(event=>({type:String(event.type||'Repair Update'),message:String(event.message||''),createdAt:new Date(event.createdAt).toISOString()}));
  const milestones=[
    ['checkedInAt','Checked In','Your device was checked in for repair.'],
    ['estimateRequestedAt','Estimate Ready','A repair estimate was prepared for your review.'],
    ['approvedAt','Estimate Approved','Approval was recorded for the repair estimate.'],
    ['readyForPickupAt','Ready for Pickup','Your device was marked ready for pickup.'],
    ['completedAt','Repair Complete','Repair work was marked complete.'],
    ['pickupAt','Device Collected','Your device was collected from GotCracked.'],
    ['shippedAt','Return Shipment Sent','Your return shipment was sent.'],
    ['deliveredAt','Return Shipment Delivered','Your return shipment was recorded as delivered.']
  ];
  for(const [key,type,message] of milestones)if(r[key]&&Number.isFinite(new Date(r[key]).getTime()))events.push({type,message,createdAt:new Date(r[key]).toISOString()});
  const seen=new Set(),rows=events.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).filter(event=>{const key=[event.createdAt,event.type,event.message].join('|');if(seen.has(key))return false;seen.add(key);return true;});
  if(!rows.length)return '';
  return '<details class="repair-timeline"><summary>Repair Timeline</summary><ol>'+rows.map(event=>'<li><time datetime="'+esc(event.createdAt)+'">'+esc(dateTime(event.createdAt))+'</time><strong>'+esc(humanLabel(event.type,'Repair Update'))+'</strong>'+(event.message?'<p>'+esc(event.message)+'</p>':'')+'</li>').join('')+'</ol></details>';
}
function repairTiming(r){
  if(isClosedRepair(r)||isReadyRepair(r))return '';
  const promised=r.promisedAt&&Number.isFinite(Date.parse(r.promisedAt))?'<div class="repair-detail"><small>Estimated Completion</small><strong>'+esc(dateTime(r.promisedAt))+'</strong></div>':'';
  const parts=({need_to_order_parts:'Order Needed',awaiting_parts:'Waiting for Parts'})[r.status]||'';
  return promised+(parts?'<div class="repair-detail"><small>Parts</small><strong>'+esc(parts)+'</strong></div>':'');
}
function repairCard(r,compact=false){const [label,stage,nextTitle,nextBody]=statusInfo(r),hasFinalTotal=Number(r.totalCents)>0||Boolean(r.approvedAt||r.receipt),displayTotal=hasFinalTotal?Number(r.totalCents||0):r.estimateCents,hasQuotedPrice=hasFinalTotal||Boolean(r.estimateRevision)||Number(displayTotal)>0,balance=Math.max(0,Number(r.balanceDueCents||0));return`<article class="repair-card" data-ticket-id="${esc(r.id)}"><div class="repair-top"><div><span class="repair-ticket">${esc(r.ticket)}</span><h3>${esc(deviceName(r))}</h3><p class="repair-issue">${esc(r.issue||'Repair service')}</p></div><span class="repair-status">${esc(label)}</span></div>${compact?'':`<div class="repair-next"><span class="repair-next-icon">→</span><div><strong>${esc(nextTitle)}</strong><p>${esc(r.publicNotes||nextBody)}</p></div></div>${progress(stage)}`}<div class="repair-details">${compact?'':repairTiming(r)}<div class="repair-detail"><small>${hasFinalTotal?'Repair Total':'Estimate'}</small><strong>${hasQuotedPrice?money(displayTotal):'Pending'}</strong></div><div class="repair-detail"><small>Paid</small><strong>${money(r.amountPaidCents)}</strong></div><div class="repair-detail"><small>Balance</small><strong>${balance>0?money(balance):'Paid / None Due'}</strong></div>${compact?`<div class="repair-detail"><small>Last Update</small><strong>${esc(date(r.updatedAt))}</strong></div>`:''}</div>${compact?'':shippingMarkup(r)+warrantyMarkup(r)+estimateMarkup(r)}${repairLineItemsMarkup(r)}${repairTimelineMarkup(r)}<p class="estimate-decision-status" data-estimate-status role="status" aria-live="polite"></p><div class="repair-actions">${r.actions?.canApprove&&r.estimateRevision?`<button class="action-primary" type="button" data-account-action="approve" data-ticket="${esc(r.id)}" data-estimate-revision="${esc(r.estimateRevision)}">Approve ${r.estimateCents?money(r.estimateCents):'Estimate'}</button><button class="action-danger" type="button" data-account-action="decline" data-ticket="${esc(r.id)}" data-estimate-revision="${esc(r.estimateRevision)}">Decline</button>`:''}${r.actions?.canPay?`<button type="button" data-account-pay="${esc(r.id)}">Pay Before Pickup</button>`:''}${r.receipt?`<button type="button" data-account-receipt="${esc(r.id)}">View Receipt</button>`:''}${r.outboundTracking?`<a href="${esc(trackingUrl(r.outboundCarrier,r.outboundTracking))}" target="_blank" rel="noopener">Track Shipment ↗</a>`:''}</div></article>`}
function renderMetrics(repairs){const active=repairs.filter(r=>!isClosedRepair(r)),ready=repairs.filter(isReadyRepair).length,due=repairs.reduce((n,r)=>n+Math.max(0,Number(r.balanceDueCents||0)),0),warranties=repairs.filter(r=>r.warrantyExpiresAt&&new Date(`${r.warrantyExpiresAt}T23:59:59`).getTime()>=Date.now()).length;$('#account-metrics').innerHTML=[['Active Repairs',active.length],['Ready Now',ready],['Warranty Coverage',warranties],['Account Balance',money(due)]].map(([k,v])=>`<div class="account-metric"><small>${k}</small><strong>${v}</strong></div>`).join('')}
function render(repairsOnly=false){setRefreshStatus();const repairs=bundle?.repairs||[],active=repairs.filter(r=>!isClosedRepair(r)),history=repairs.filter(isClosedRepair);const first=bundle?.customer?.firstName||'';$('#customer-greeting').textContent=first?`Hi, ${first}.`:'Your Repairs';$('#customer-subtitle').textContent=repairs.length?`${repairs.length} repair record${repairs.length===1?'':'s'} connected to your verified GotCracked account.`:'Your account is verified and ready for your first repair.';renderMetrics(repairs);$('#active-repairs').innerHTML=active.length?active.map(r=>repairCard(r)).join(''):'<div class="account-empty"><strong>No Active Repairs Right Now.</strong><br>Your completed repairs and receipts stay saved below.</div>';$('#repair-history').innerHTML=history.length?history.map(r=>repairCard(r,true)).join(''):'<div class="account-empty">Completed repairs will appear here with their receipt and warranty details.</div>';if(!repairsOnly){showDash();globalThis.GotCrackedCustomerNotifications?.render(bundle?.notificationPreferences,accountViewRevision);}}
function setRefreshStatus(message='') {
  const notice=$('#account-refresh-status'),output=$('#account-refresh-message');
  if(!notice)return;notice.hidden=!message;if(output)output.textContent=message;
}
async function loadProfile({quiet=false,initial=false}={}) {
  const revision=accountViewRevision,requestRevision=++profileRequestRevision;
  const current=()=>!accountSessionClosing&&revision===accountViewRevision&&requestRevision===profileRequestRevision;
  if(accountSessionClosing)return false;
  try {
    const data=await api('profile');if(!current())return false;
    bundle=data;render();if(!quiet)toast('Repair status is up to date.');return true;
  } catch(error) {
    if(!current())return false;
    if(error.status===401||error.status===403) {
      localStorage.removeItem(SESSION_KEY);legacyToken='';hideRepairRecords(!initial);
      setStatus($('#lookup-form'),'Sign in again to view your repairs.');
      if(!quiet)toast('Sign in again to view your repairs.');
    } else if(bundle&&(error.status==null||error.status===408||error.status===429||error.status>=500)) {
      showDash();setRefreshStatus('Your last loaded repair details are still shown. We could not load an update. Try again or contact the shop.');
      if(!quiet)toast('Could not refresh your repairs. Your last loaded details are still shown.');
    } else {showAuth();if(!initial)setStatus($('#lookup-form'),error.message);}
    return false;
  }
}
// Only refresh signed-in, visible repair lists. Keep decisions, open
// receipts and notification preference drafts intact while status changes.
let checkingRepairs=false,lastRepairCheck=0;
function watchingRepairs(){
  return !document.hidden&&!accountSessionClosing&&bundle?.repairs?.some(r=>!isClosedRepair(r))&&
    !pendingEstimateDecisions.size&&!DIALOG?.open&&!document.activeElement?.closest?.('.repair-card');
}
async function checkRepairs(){
  if(checkingRepairs||!watchingRepairs()||Date.now()-lastRepairCheck<15000)return;
  checkingRepairs=true;lastRepairCheck=Date.now();
  const before=bundle,session=accountViewRevision,revision=profileRequestRevision;
  const current=()=>session===accountViewRevision&&revision===profileRequestRevision&&before===bundle&&!accountSessionClosing;
  try{
    const next=await api('profile');
    if(!current()||!watchingRepairs()||!Array.isArray(next?.repairs))return;
    if(JSON.stringify(next.customer)!==JSON.stringify(before.customer)){hideRepairRecords(false);return;}
    if(JSON.stringify(next.repairs)===JSON.stringify(before.repairs))return;
    const opened=$('.repair-card details[open]').map(el=>[el.closest('.repair-card')?.dataset.ticketId,el.className]);
    bundle.repairs=next.repairs;render(true);
    for(const el of $('.repair-card details'))if(opened.some(([id,name])=>id===el.closest('.repair-card')?.dataset.ticketId&&name===el.className))el.open=true;
    setRefreshStatus('Repair details updated.');
  }catch(error){
    if(current()&&(error.status===401||error.status===403)){legacyToken='';localStorage.removeItem(SESSION_KEY);hideRepairRecords(false);}
    else if(current())setRefreshStatus('Showing the last repair update. We will check again shortly.');
  }finally{checkingRepairs=false;}
}
if(typeof window!=='undefined'&&typeof window.setInterval==='function'){
  window.setInterval(checkRepairs,45000);
  document.addEventListener('visibilitychange',checkRepairs);
}
async function handlePaymentReturn(){
  const viewRevision=accountViewRevision,current=()=>!accountSessionClosing&&viewRevision===accountViewRevision;
  if(!current()||paymentReturnHandled||!PAYMENT_RETURN)return;
  paymentReturnHandled=true;history.replaceState(null,'',location.pathname+location.hash);
  if(PAYMENT_RETURN==='cancelled'){toast('Checkout Was Closed. Check Your Current Payment Status Below.');return}
  toast('Returned from secure checkout. Refreshing your recorded payment status.');
  for(let attempt=0;attempt<3;attempt++){
    if(attempt)await new Promise(resolve=>setTimeout(resolve,1400+attempt*500));
    if(!current())return;
    await loadProfile({quiet:true});
    if(!current())return;
    const repair=bundle?.repairs?.find(r=>r.id===PAYMENT_RETURN_REPAIR);
    if(repair&&Number(repair.balanceDueCents||0)<=0&&String(repair.paymentStatus)==='paid'){toast('Payment verified and applied to your repair.');return}
  }
  if(current())toast('Payment has not been verified yet. Refresh or contact GotCracked before paying again.');
}
function openDialog(html){DIALOG_CONTENT.innerHTML=html;if(!DIALOG.open)DIALOG.showModal()}function closeDialog(){if(DIALOG.open)DIALOG.close()}function paymentDialog(r){const balance=Math.max(0,Number(r.balanceDueCents||0)),payment=r.onlinePayment||bundle?.onlinePayment||{},providerLabel=payment.providerLabel||'Secure Online Checkout',status=humanLabel(payment.connectionStatus,'Disconnected');openDialog(`<div class="dialog-body"><p class="account-section-kicker">Pay Before Pickup</p><h2>${esc(r.ticket)} · ${esc(deviceName(r))}</h2><p>${payment.staffAttachedInvoice?'Invoice Base Balance · Tax Included':'Remaining Verified Balance'}</p><div class="dialog-money">${money(balance)}</div><div class="dialog-grid"><div class="dialog-row"><span>Repair Total</span><strong>${money(r.totalCents)}</strong></div><div class="dialog-row"><span>Already Paid</span><strong>${money(r.amountPaidCents)}</strong></div><div class="dialog-row"><span>Payment Status</span><strong>${esc(humanLabel(r.paymentStatus,'Unpaid'))}</strong></div><div class="dialog-row"><span>Online Checkout</span><strong>${payment.available?esc(providerLabel):payment.staffAttachedInvoice?'Saved Invoice Unavailable':payment.architectureReady?`Patriot Setup in Progress · ${esc(status)}`:'Not Available'}</strong></div></div><p>${esc(payment.message||'Online payment is not available for this repair yet.')}</p><div class="dialog-actions">${payment.available?`<button class="action-primary" type="button" data-account-start-payment="${esc(r.id)}">Pay Securely with ${esc(providerLabel)}</button>`:''}<a href="mailto:hello@gotcracked.co?subject=${encodeURIComponent(`Payment question ${r.ticket}`)}">Ask About Payment →</a><button type="button" data-account-dialog-close>Close</button></div></div>`)}
function receiptDialog(r){const x=r.receipt;if(!x)return;const lines=Array.isArray(x.lineItems)?x.lineItems:[];openDialog(`<div class="dialog-body"><p class="account-section-kicker">GotCracked Receipt</p><h2>${esc(x.number||'Receipt')}</h2><p>${esc(r.ticket)} · ${esc(x.deviceDescription||deviceName(r))}</p><div class="dialog-grid"><div class="dialog-row"><span>Date</span><strong>${esc(date(x.businessDate||x.createdAt))}</strong></div><div class="dialog-row"><span>Payment</span><strong>${esc(paymentMethodLabel(x.paymentMethod))}</strong></div></div>${lines.length?`<table class="receipt-lines"><tbody>${lines.map(l=>`<tr><td>${esc(l.description||l.sku||l.item_type||'Repair item')} × ${esc(l.quantity||1)}</td><td>${money(l.line_total_cents??(Number(l.quantity||1)*Number(l.unit_price_cents||0)))}</td></tr>`).join('')}</tbody></table>`:''}<div class="dialog-grid"><div class="dialog-row"><span>Subtotal</span><strong>${money(x.subtotalCents)}</strong></div><div class="dialog-row"><span>Tax</span><strong>${money(x.taxCents)}</strong></div><div class="dialog-row"><span>Total</span><strong>${money(x.totalCents)}</strong></div><div class="dialog-row"><span>Paid</span><strong>${money(x.amountPaidCents)}</strong></div></div>${warrantyMarkup(r)}<div class="dialog-actions"><button type="button" data-account-dialog-close>Done</button></div></div>`)}
$('#lookup-form')?.addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,button=$('button[type="submit"]',form);
  if(button.disabled||accountSessionClosing)return;
  hideRepairRecords();
  const viewRevision=accountViewRevision,requestRevision=++authRequestRevision,current=()=>!accountSessionClosing&&viewRevision===accountViewRevision&&requestRevision===authRequestRevision;
  pendingIdentifier=$('#customer-identifier').value.trim();setStatus(form,'');busy(button,true,'Sending Code.');
  try{while(pendingAccountRequests.size)await Promise.allSettled([...pendingAccountRequests]);if(!current())return;const data=await api('request_code',{identifier:pendingIdentifier});if(!current())return;challengeId=data.challengeId;showVerify();setStatus($('#verify-form'),'A secure code was requested.',false)}
  catch(error){if(current())setStatus(form,error.message)}finally{busy(button,false)}
});
$('#verify-form')?.addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,button=$('button[type="submit"]',form),code=$('#customer-code').value.trim();
  if(button.disabled||accountSessionClosing)return;
  const viewRevision=accountViewRevision,requestRevision=authRequestRevision,current=()=>!accountSessionClosing&&viewRevision===accountViewRevision&&requestRevision===authRequestRevision;
  const back=$('#verify-back'),resend=$('#resend-code');setStatus(form,'');busy(button,true,'Verifying.');if(back)back.disabled=true;if(resend)resend.disabled=true;
  try{await api('verify_code',{challengeId,code});if(!current())return;if(!(await loadProfile({quiet:true})))throw new Error('Your code was verified, but your repairs could not load. Please try again.');if(!current())return;if(PAYMENT_RETURN)await handlePaymentReturn();else toast('Welcome to your GotCracked account.')}
  catch(error){if(current())setStatus(form,error.message)}finally{busy(button,false);if(back)back.disabled=false;if(resend)resend.disabled=false}
});
function hideRepairRecords(focusIdentifier=true){accountViewRevision++;bundle=null;globalThis.GotCrackedCustomerNotifications?.clear();setRefreshStatus();closeDialog();if(DIALOG_CONTENT)DIALOG_CONTENT.textContent='';showAuth();showLookup(focusIdentifier);for(const selector of ['#active-repairs','#repair-history','#account-metrics','#customer-greeting','#customer-subtitle']){const node=$(selector);if(node)node.textContent='';}}
let resendAvailableAt=0;
$('#verify-back')?.addEventListener('click',()=>{const submit=$('button[type="submit"]',$('#verify-form'));if(!submit?.disabled&&!accountSessionClosing)showLookup()});
$('#resend-code')?.addEventListener('click',async e=>{
  const b=e.currentTarget;if(b.disabled||accountSessionClosing)return;if(!pendingIdentifier)return showLookup();
  if(Date.now()<resendAvailableAt){setStatus($('#verify-form'),`Please wait ${Math.ceil((resendAvailableAt-Date.now())/1000)} seconds before requesting another code.`);return}
  const viewRevision=accountViewRevision,requestRevision=authRequestRevision,current=()=>!accountSessionClosing&&viewRevision===accountViewRevision&&requestRevision===authRequestRevision;
  busy(b,true,'Sending.');try{const data=await api('request_code',{identifier:pendingIdentifier});if(!current())return;challengeId=data.challengeId;resendAvailableAt=Date.now()+30000;$('#customer-code').value='';setStatus($('#verify-form'),'A new code was requested. You can request another in 30 seconds.',false)}catch(error){if(current())setStatus($('#verify-form'),error.message)}finally{busy(b,false)}
});
for(const selector of ['#refresh-account','#retry-account-refresh'])$(selector)?.addEventListener('click',async e=>{
  const button=e.currentTarget;if(button.disabled||accountSessionClosing)return;
  const revision=accountViewRevision;busy(button,true,'Refreshing.');
  try{const loaded=await loadProfile({quiet:true});if(revision!==accountViewRevision||accountSessionClosing)return;toast(loaded?'Latest repair status loaded.':'Could not refresh your repairs. Please try again.');}
  finally{busy(button,false);}
});
SIGNOUT?.addEventListener('click',async()=>{
  if(SIGNOUT.disabled)return;
  accountSessionClosing=true;hideRepairRecords();showSessionAction(true);busy(SIGNOUT,true,'Signing Out.');
  const revision=accountViewRevision;let failed=false;
  try{
    // A pending migration or code verification can still set the browser cookie.
    // Let those already-sent responses finish, then make logout the final request.
    while(pendingAccountRequests.size)await Promise.allSettled([...pendingAccountRequests]);
    if(revision!==accountViewRevision)return;
    const data=await api('logout');if(revision!==accountViewRevision)return;
    if(data.localSessionCleared!==true)throw new Error('Sign-out could not be confirmed. Please try again.');
    localStorage.removeItem(SESSION_KEY);legacyToken='';accountSessionClosing=false;showSessionAction(false);
    toast(data.upstreamRevoked===false?'Signed Out on This Device. Server Session Revocation Could Not Be Confirmed.':'Signed Out.');
  }catch(error){
    if(revision!==accountViewRevision)return;
    failed=true;showSessionAction(true);
    setStatus($('#lookup-form'),'Sign-out could not be confirmed. Your repairs are hidden. Use Retry Sign-Out before leaving this device.');
  }finally{
    if(revision===accountViewRevision){busy(SIGNOUT,false);SIGNOUT.textContent=failed?'Retry Sign-Out':'Sign Out';}
  }
});
document.addEventListener('click',async e=>{const target=e.target instanceof Element?e.target:null;if(!target)return;if(target.closest('[data-account-dialog-close]'))return closeDialog();const startPayment=target.closest('[data-account-start-payment]');if(startPayment){if(startPayment.disabled||accountSessionClosing)return;const revision=accountViewRevision,current=()=>!accountSessionClosing&&revision===accountViewRevision;const r=bundle?.repairs?.find(x=>x.id===startPayment.dataset.accountStartPayment);if(!r)return;busy(startPayment,true,'Opening Secure Checkout…');try{const data=await api('create_payment_checkout',{ticketId:r.id});if(!current())return;const checkout=new URL(data.checkoutUrl);if(checkout.protocol!=='https:')throw new Error('Secure checkout returned an invalid destination.');location.assign(checkout.href);return}catch(error){if(current())toast(error.message||'Secure checkout is not available yet.')}finally{if(current())busy(startPayment,false)}return}const pay=target.closest('[data-account-pay]');if(pay){const r=bundle?.repairs?.find(x=>x.id===pay.dataset.accountPay);if(r)return paymentDialog(r)}const receipt=target.closest('[data-account-receipt]');if(receipt){const r=bundle?.repairs?.find(x=>x.id===receipt.dataset.accountReceipt);if(r)return receiptDialog(r)}const action=target.closest('[data-account-action]');if(action)await recordEstimateDecision(action)});DIALOG?.addEventListener('click',e=>{if(e.target===DIALOG)closeDialog()});DIALOG?.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
globalThis.GotCrackedCustomerNotificationAccount={current:()=>!accountSessionClosing&&bundle?{preferences:bundle.notificationPreferences,revision:accountViewRevision}:null,save:async preferences=>{if(accountSessionClosing||!bundle)throw new Error('Sign In Again to Change Repair Updates.');const revision=accountViewRevision;++profileRequestRevision;const data=await api('notification_preferences',{preferences});if(accountSessionClosing||revision!==accountViewRevision)throw new Error('The Customer Session Changed. Sign In Again.');bundle.notificationPreferences=data.notificationPreferences;return data.notificationPreferences;}};
(async()=>{const signedIn=await loadProfile({quiet:true,initial:true});if(signedIn)await handlePaymentReturn();else if(matchMedia('(hover:hover) and (pointer:fine)').matches)setTimeout(()=>{
  if(document.activeElement===document.body&&!AUTH.hidden&&!LOOKUP.hidden)$('#customer-identifier')?.focus();
},60)})()
})();

