/* Public kiosk requests only. No staff session, stored customer data, or SDK. */
(() => {
  'use strict';
  const config=window.GOTCRACKED_KIOSK_CONFIG;
  const base=config.apiUrl;
  const key=config.publicApiKey;
  const permitted=new Set(['public-intake','public-media']);
  async function invoke(name,options={}){
    if(!permitted.has(name))throw Error('This Action Is Unavailable On The Check-In Tablet.');
    const method=options.method||'POST',controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch(base+'/functions/v1/'+name,{
        method,headers:{apikey:key,'Content-Type':'application/json'},
        body:method==='GET'?undefined:JSON.stringify(options.body||{}),
        signal:controller.signal,credentials:'omit',cache:'no-store'
      });
      const data=await response.json();
      return response.ok?{data,error:null}:{data,error:{status:response.status,message:data?.error||'Unable To Confirm Check-In.'}};
    }finally{clearTimeout(timer);}
  }
  window.supabaseClient=Object.freeze({supabaseUrl:base,supabaseKey:key,functions:Object.freeze({invoke})});
})();
