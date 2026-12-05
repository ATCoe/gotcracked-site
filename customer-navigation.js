/* Account pages do not load the intake app; keep their menu fully usable. */
(() => {
  const menu=document.querySelector('.menu-button'),nav=document.querySelector('#site-nav');
  if(!menu||!nav)return;
  const setMenu=open=>{const show=Boolean(open)&&matchMedia('(max-width: 980px)').matches;nav.classList.toggle('open',show);menu.setAttribute('aria-expanded',String(show));menu.setAttribute('aria-label',show?'Close Menu':'Open Menu');document.body.classList.toggle('nav-open',show);};
  menu.addEventListener('click',()=>setMenu(!nav.classList.contains('open')));
  nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>setMenu(false)));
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
  document.addEventListener('click',event=>{if(event.target instanceof Element&&!event.target.closest('.site-header'))setMenu(false)});
  addEventListener('resize',()=>{if(!matchMedia('(max-width: 980px)').matches)setMenu(false)});
})();
