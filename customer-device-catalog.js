/* Public device choices share Portal's catalog. Supplier prices and account data
 * are never read here. The original text field remains the submission contract. */
(() => {
  'use strict';
  if (window.GotCrackedCustomerDeviceCatalog) return;
  const PAGE_SIZE = 250;
  const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const categories = value => ({Phone:['Phone'],Tablet:['Tablet'],Laptop:['Laptop'],Desktop:['Desktop'],Computer:['Laptop','Desktop'],'Game console':['Console'],'Other device':['Other']})[value] || [];
  const compare = (a,b) => a.localeCompare(b, undefined, {numeric:true,sensitivity:'base'});
  const displayName = row => normalize(row.name).startsWith(normalize(row.manufacturer)) ? row.name : row.manufacturer + ' ' + row.name;
  const readDevice=new WeakMap();
  function deviceFields(form) { return readDevice.get(form)?.() || {}; }
  function modelFamily(row) {
    // Some catalog imports use the manufacturer as the family. Recognize console
    // generations from the model name only, never from the brand alone.
    if(row.category==='Console'){
      const generation=row.name.match(/^(?:PlayStation [1-5]|Xbox One|Xbox Series [XS]|Xbox 360|(?:Nintendo )?Switch(?: 2)?|(?:Nintendo )?Wii U|(?:Nintendo )?Wii)\b/i);
      if(generation)return generation[0];
    }
    return row.family&&normalize(row.family)!==normalize(row.manufacturer)?row.family:'';
  }

  async function loadModels(client) {
    if (!client?.from) throw new Error('Device choices are unavailable.');
    const rows=[], seen=new Set();
    for (let offset=0; ; offset+=PAGE_SIZE) {
      const result=await client.from('device_catalog_models')
        .select('id,name,category,family,model_numbers,manufacturer:device_catalog_manufacturers(name)')
        .eq('active',true).order('id').range(offset,offset+PAGE_SIZE-1);
      if (result.error) throw result.error;
      const page=result.data || [];
      if (!Array.isArray(page) || page.length>PAGE_SIZE) throw new Error('Invalid device catalog page.');
      for (const row of page) {
        if (!row.id || seen.has(row.id)) throw new Error('Device catalog pagination did not advance.');
        seen.add(row.id);
        const manufacturer=row.manufacturer?.name;
        if (manufacturer && row.name && ['Phone','Tablet','Laptop','Desktop','Console','Other'].includes(row.category)) rows.push({...row,manufacturer});
      }
      if (page.length<PAGE_SIZE) break;
    }
    return rows;
  }

  function enhance(form,modelsPromise) {
    const original=form.querySelector('[name="model"],[name="device"]');
    const originalLabel=original?.closest('label');
    if (!original || !originalLabel || form.querySelector('[data-device-catalog]')) return;
    const type=form.querySelector('[name="deviceType"]');
    const root=document.createElement('fieldset');
    root.className='customer-device-catalog';root.dataset.deviceCatalog='';
    const legend=document.createElement('legend');legend.textContent='Find Your Device';root.appendChild(legend);
    const controls=document.createElement('div');controls.className='customer-device-catalog-fields';root.appendChild(controls);
    const field=(caption,tag,id) => {
      const label=document.createElement('label');label.textContent=caption;
      const control=document.createElement(tag);control.id=`${form.id || 'request'}-catalog-${id}`;
      label.htmlFor=control.id;control.setAttribute('data-preserve-case','');label.appendChild(control);controls.appendChild(label);return control;
    };
    const optionalType=type?null:field('Device Type','select','type');
    const typeControl=type || optionalType;
    const option=(value,label) => {const node=document.createElement('option');node.value=value;node.textContent=label;return node;};
    if (optionalType) for (const [value,label] of [['','Choose Device Type'],['Phone','Phone'],['Tablet','Tablet'],['Laptop','Laptop'],['Desktop','Desktop'],['Computer','Computer (Type Not Sure)'],['Game console','Game Console'],['Other device','Other Device']]) optionalType.appendChild(option(value,label));
    const brand=field('Brand','select','brand');
    const customBrand=field('Other Brand (Optional)','input','custom-brand');customBrand.maxLength=80;
    const family=field('Device Family (Optional)','select','family');
    const search=field('Find a Model or Model Number','input','search');search.type='search';search.autocomplete='off';search.placeholder='e.g. A2779, XT2419, iPad 9';search.maxLength=160;
    const model=field('Model','select','model');
    const number=field('Model Number (Optional)','input','number');number.maxLength=80;number.closest('label').hidden=true;
    const status=document.createElement('p');status.className='customer-device-catalog-status';status.setAttribute('role','status');root.appendChild(status);
    originalLabel.before(root);
    let rows=[], loaded=false, selected=null;
    const selectedRows=() => rows.filter(row=>categories(typeControl.value).includes(row.category));
    const brandName=()=>brand.value==='__manual__'?customBrand.value.trim():brand.value;
    const categoryName=()=>({'Game console':'Game Console','Other device':'Device'})[typeControl.value]||typeControl.value||'Device';
    const unknownFamily=()=>family.value||(typeControl.value==='Game console'&&normalize(brandName())==='sony'?'PlayStation':'');
    const unknownLabel=()=>displayName({manufacturer:brandName(),name:unknownFamily()||categoryName()})+(family.value?' (Version Not Sure)':' (Model Not Sure)');
    const selectionLabel=()=>selected?.id==='__unknown__'?unknownLabel():selected?displayName(selected):'';
    readDevice.set(form,()=>{
      const manufacturer=brandName(),known=selected&&selected.id!=='__unknown__',text=original.value.trim();
      const unknown=selected?.id==='__unknown__'&&text===unknownLabel();
      const deviceModel=known?selected.name:unknown?'':text;
      const legacy=unknown?text:manufacturer&&text?displayName({manufacturer,name:text}):text;
      return {
        ...(typeControl.value?{deviceType:known&&typeControl.value==='Computer'?selected.category:typeControl.value}:{}),
        ...(legacy?{model:legacy}:{}),manufacturer,deviceModel,deviceFamily:unknown?unknownFamily():family.value||(known?modelFamily(selected):''),
        modelNumber:known?selected.matchedNumber:number.closest('label').hidden?'':number.value.trim()
      };
    });
    const notify=() => original.dispatchEvent(new Event('input',{bubbles:true}));
    const clearSelection=() => {
      // A response or filter change must not erase a manually entered draft.
      const previous=selected;selected=null;
      if (previous && original.value===previous.label) {original.value='';notify();}
      originalLabel.hidden=false;
    };
    const populateModels=() => {
      const manual=model.value==='__manual__';
      const query=normalize(search.value), available=selectedRows().filter(row=>row.manufacturer===brand.value&&(!family.value||modelFamily(row)===family.value));
      const matches=available.filter(row=>!query || normalize([row.name,...(row.model_numbers||[])].join(' ')).includes(query));
      if (selected && available.some(row=>row.id===selected.id) && !matches.some(row=>row.id===selected.id)) matches.unshift(selected);
      model.replaceChildren(option('','Choose Model'));
      for (const row of matches.sort((a,b)=>compare(a.name,b.name))) model.appendChild(option(row.id,row.name));
      model.appendChild(option('__manual__','Other / Enter Manually'));
      model.appendChild(option('__unknown__',"I'm Not Sure"));
      model.value=selected?.id || (manual?'__manual__':'');
      model.disabled=!typeControl.value||!brand.value;
      search.disabled=model.disabled||!available.length;
      if (loaded) status.textContent=!typeControl.value?'Choose a device type to browse models.':!brand.value?'Choose a brand, or enter your device below.':`${matches.length} model${matches.length===1?'':'s'} found. You can enter an unlisted model or choose “I'm Not Sure.”`;
    };
    const populateFamilies=()=>{
      const names=[...new Set(selectedRows().filter(row=>row.manufacturer===brand.value).map(modelFamily).filter(Boolean))].sort(compare);
      family.replaceChildren(option('','All Models / Not Sure'),...names.map(name=>option(name,name)));
      family.value='';family.closest('label').hidden=names.length===0;
      customBrand.closest('label').hidden=brand.value!=='__manual__';
      populateModels();
    };
    const populateBrands=() => {
      const previous=brand.value;
      brand.replaceChildren(option('','Choose Brand'));
      for (const name of [...new Set(selectedRows().map(row=>row.manufacturer))].sort(compare)) brand.appendChild(option(name,name));
      brand.appendChild(option('__manual__','Other / Not Sure'));
      brand.value=[...brand.options].some(row=>row.value===previous)?previous:'';
      brand.disabled=!typeControl.value;
      populateFamilies();
    };
    status.textContent='Loading device choices. You can enter your device below.';
    populateBrands();
    const clearModel=()=>{clearSelection();model.value='';number.value='';number.closest('label').hidden=true;search.value='';};
    typeControl.addEventListener('change',()=>{clearModel();brand.value='';customBrand.value='';populateBrands();});
    brand.addEventListener('change',()=>{clearModel();customBrand.value='';populateFamilies();});
    family.addEventListener('change',()=>{clearModel();populateModels();notify();});
    customBrand.addEventListener('input',()=>{
      if(selected?.id==='__unknown__'){selected.label=unknownLabel();original.value=selected.label;}
      notify();
    });
    search.addEventListener('input',populateModels);
    model.addEventListener('change',()=>{
      number.closest('label').hidden=!['__manual__','__unknown__'].includes(model.value);
      if(number.closest('label').hidden)number.value='';
      const candidate=model.value==='__unknown__' && brand.value
        ? {id:'__unknown__'}
        : rows.find(row=>row.id===model.value && row.manufacturer===brand.value && categories(typeControl.value).includes(row.category));
      if (!candidate) {clearSelection();if(model.value==='__manual__')original.focus();return;}
      const matchedNumber=(candidate.model_numbers||[]).find(alias=>normalize(alias)===normalize(search.value))||'';
      selected={...candidate,matchedNumber};selected.label=selectionLabel();original.value=selected.label;originalLabel.hidden=true;notify();
    });
    original.addEventListener('input',()=>{
      if (selected && original.value!==selected.label) {selected=null;model.value='';originalLabel.hidden=false;}
    });
    form.addEventListener('reset',()=>queueMicrotask(()=>{selected=null;brand.value='';customBrand.value='';clearModel();if(optionalType)optionalType.value='';originalLabel.hidden=false;populateBrands();}));
    return modelsPromise.then(models=>{
      if (!root.isConnected) return;
      rows=models;loaded=true;populateBrands();
    }).catch(()=>{
      if (!root.isConnected) return;
      populateBrands();
      status.textContent='Device choices are temporarily unavailable. Enter your device below, or describe it if you are not sure.';
      originalLabel.hidden=Boolean(selected);
    });
  }

  const forms=[...document.querySelectorAll('#booking-form,#appointment-form')].filter(form=>form.querySelector('[name="model"],[name="device"]'));
  const pending=forms.length?loadModels(window.supabaseClient):Promise.resolve([]);
  const ready=Promise.all(forms.map(form=>enhance(form,pending)));
  window.GotCrackedCustomerDeviceCatalog=Object.freeze({ready,deviceFields,...(window.__GC_TEST__?{loadModels,enhance,displayName,categories}: {})});
})();
