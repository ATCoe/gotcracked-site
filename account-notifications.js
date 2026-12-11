(()=>{
 'use strict';
 if(window.GotCrackedCustomerNotifications)return;
 const events=[['status_changed','Repair Status Changes'],['parts_ready','Parts Ready'],['invoice_ready','Invoice Ready']];
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let revision=null,state=null,busy=false;
 function host(){return document.getElementById('account-update-preferences');}
 function clear(){revision=null;state=null;busy=false;host()?.remove();}
 function values(form){return events.map(([event])=>({event,email:form.querySelector('[data-update-event="'+event+'"][data-update-channel="email"]').checked,sms:form.querySelector('[data-update-event="'+event+'"][data-update-channel="sms"]').checked}));}
 function dirty(form){return JSON.stringify(values(form))!==JSON.stringify(events.map(([event])=>{const item=state?.events?.find(row=>row.event===event);return {event,email:item?.email===true,sms:item?.sms===true};}));}
 function channelHint(channel){
  const item=state?.channels?.[channel]||{};
  if(channel==='sms'&&item.blocked)return 'Texts Are Stopped. Reply START Before Choosing Text Updates Again.';
  if(!item.providerReady)return channel==='sms'?'Text Updates Are Not Active at the Shop Yet.':'Email Updates Are Temporarily Unavailable.';
  if(!item.verified)return channel==='sms'?'Sign In With Your Phone to Enable Text Updates.':'Sign In With Your Email to Enable Email Updates.';
  return channel==='sms'?'Reply STOP to Stop Text Updates.':'Turn Off Any Email Update Here or Use Its Unsubscribe Link.';
 }
 function render(preferences,viewRevision,message=''){
  if(!preferences){clear();return;}
  let section=host(),form=section?.querySelector('form');
  if(preferences.unavailable&&revision===viewRevision&&form){if(!busy){const out=form.querySelector('[role="status"]');if(out)out.textContent='Preferences Could Not Be Refreshed. Your Displayed Choices Have Not Been Changed.';}return;}
  if(!message&&revision===viewRevision&&form&&(busy||dirty(form)))return;
  revision=viewRevision;state=preferences;
  if(!section){const dashboard=document.getElementById('account-dashboard');if(!dashboard)return;section=document.createElement('section');section.id='account-update-preferences';section.className='account-update-preferences';dashboard.appendChild(section);}
  if(preferences.unavailable){section.innerHTML='<h2>Repair Update Preferences</h2><p role="status">Preferences Could Not Be Loaded. No Settings Were Changed. Refresh Your Account to Try Again.</p>';return;}
  section.innerHTML='<h2>Repair Update Preferences</h2><p>Choose optional updates for the repairs connected to your verified account. New preferences start off. Receipts and sign-in codes are separate.</p><form><div class="account-update-grid"><div class="account-update-head"><span>Update</span><span>Email</span><span>Text</span></div>'+events.map(([event,label])=>{
   const item=state.events?.find(row=>row.event===event)||{};
   return '<div class="account-update-row"><strong>'+label+'</strong>'+['email','sms'].map(channel=>'<label><span class="account-update-channel">'+(channel==='email'?'Email':'Text')+'</span><input type="checkbox" data-update-event="'+event+'" data-update-channel="'+channel+'" aria-label="'+esc((channel==='email'?'Email: ':'Text: ')+label)+'" '+(item[channel]===true?'checked':'')+' '+(!state.channels?.[channel]?.canEnable&&item[channel]!==true?'disabled':'')+'></label>').join('')+'</div>';
  }).join('')+'</div><div class="account-update-hints"><p>'+esc(channelHint('email'))+'</p><p>'+esc(channelHint('sms'))+'</p></div><div class="account-update-actions"><button type="submit">Save Preferences</button><p role="status" aria-live="polite" aria-atomic="true">'+esc(message)+'</p></div></form>';
  form=section.querySelector('form');
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(busy)return;
   const started=revision,bridge=window.GotCrackedCustomerNotificationAccount,current=()=>revision===started&&form.isConnected&&bridge?.current?.()?.revision===started;
   if(!current())return;
   const selected=values(form),controls=[...form.querySelectorAll('input,button')].map(node=>[node,node.disabled]),status=form.querySelector('[role="status"]');
   busy=true;controls.forEach(([node])=>{node.disabled=true;});status.textContent='Saving Preferences.';
   try{
    const saved=await bridge.save(selected);if(!current())return;
    busy=false;state=saved;render(saved,started,'Preferences Saved.');
   }catch(error){if(current())status.textContent=String(error.message||'Preferences Could Not Be Saved. Try Again.');}
   finally{if(current()){busy=false;controls.forEach(([node,disabled])=>{node.disabled=disabled;});}}
  });
 }
 window.GotCrackedCustomerNotifications={render,clear};
 const current=window.GotCrackedCustomerNotificationAccount?.current?.();if(current)render(current.preferences,current.revision);
})();
