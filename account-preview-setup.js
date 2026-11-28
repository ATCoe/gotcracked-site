/* Synthetic visual fixture. Never include this file in production main. */
(() => {
  const nativeFetch=window.fetch.bind(window);
  let mode='records';
  const base={issue:'Synthetic audit record only.',estimateCents:0,estimateRevision:null,totalCents:0,subtotalCents:0,taxCents:0,amountPaidCents:0,balanceDueCents:0,paymentStatus:'unpaid',actions:{canApprove:false,canDecline:false,canPay:false},updatedAt:'2026-11-28T17:00:00Z',pickupAt:null};
  const repairs=[
    {...base,id:'synthetic-declined',ticket:'GC-QA-DECLINED',status:'customer_declined',device:{manufacturer:'Apple',model:'iPhone 16 Pro Max — Long Customer-Supplied Device Description for Layout Review'},issue:'Customer declined the estimate. The device is still at the shop.'},
    {...base,id:'synthetic-unrepairable',ticket:'GC-QA-RETURN',status:'unrepairable',device:{manufacturer:'Nintendo',model:'Switch'},issue:'The repair could not be completed. Pickup has not been recorded.'},
    {...base,id:'synthetic-free',ticket:'GC-QA-ZERO',status:'repair_in_progress',approvedAt:'2026-11-28T16:00:00Z',estimateRevision:'synthetic-zero-quote',device:{manufacturer:'Samsung',model:'Galaxy S24 Ultra'},issue:'Approved no-charge service. The displayed repair total should be $0.00.'},
    {...base,id:'synthetic-collected',ticket:'GC-QA-HISTORY',status:'unrepairable',pickupAt:'2026-11-28T16:30:00Z',paymentStatus:'paid',device:{manufacturer:'Lenovo',model:'ThinkPad'},issue:'Pickup was recorded. This device belongs in Repair History.',receipt:{id:'synthetic-receipt',number:'QA-NO-CHARGE',businessDate:'2026-11-28',subtotalCents:0,taxCents:0,totalCents:0,amountPaidCents:0,paymentMethod:'no_charge',lineItems:[{description:'Synthetic No-Charge Evaluation',quantity:1,unit_price_cents:0,line_total_cents:0}]}}
  ];
  window.fetch=async(input,options={})=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href);
    if(url.origin!==location.origin||url.pathname!=='/api/customer-account')return nativeFetch(input,options);
    let body;try{body=JSON.parse(options.body||'{}');}catch{body={};}
    if(body.action==='profile'){
      if(mode==='error'){mode='records';return new Response(JSON.stringify({error:'Synthetic service interruption. Your request could not be refreshed.'}),{status:503,headers:{'Content-Type':'application/json'}});}
      return new Response(JSON.stringify({customer:{firstName:'Alexandria-Samantha'},repairs:mode==='empty'?[]:repairs}),{status:200,headers:{'Content-Type':'application/json'}});
    }
    if(body.action==='logout')return new Response(JSON.stringify({ok:true,localSessionCleared:true,upstreamRevoked:true}),{status:200,headers:{'Content-Type':'application/json'}});
    return new Response(JSON.stringify({error:'Authentication, estimate decisions and payments are disabled in this synthetic preview.'}),{status:409,headers:{'Content-Type':'application/json'}});
  };
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-preview-view]');if(!button)return;
    mode=button.dataset.previewView;
    document.getElementById('refresh-account')?.click();
  });
})();
