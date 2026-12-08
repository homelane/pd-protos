/* The brand SpaceCraft wears (PD, 26 Oct 2026: one canvas for every brand, only the logo changes). HomeLane unless
   chosen: ?brand=designcafe picks one and this browser remembers it, ?brand=homelane goes back; a deployment can set
   window.SC_BRAND_ID before this script. The logo and the name follow it on the canvas, the quotation, the presentation
   and the 2D drawings. Headless (the design engine) it is HomeLane unless SC_BRAND_ID says otherwise.
   A brand added here needs only its entry and its logo files in assets/brand/. */
(function(){
  const BRANDS={
    homelane:{ id:'homelane', name:'HomeLane', tagline:'Interiors Made Easy', mark:'assets/hl_gem.svg', logo:'assets/hl_logo.svg',
      hostedLogo:'https://super.homelane.com/hlrebrand6.png' },                       // the presentation's and email's logo, served by homelane.com
    designcafe:{ id:'designcafe', name:'DesignCafe', tagline:'More Room For Joy', mark:'assets/brand/DesignCafe_Icon_Teal.svg',
      logo:'assets/brand/DesignCafe_Logo_FullColor.svg' },
  };
  const KEY='spacecraft.brand';
  let id=window.SC_BRAND_ID;
  if(!id && !window.SC_HEADLESS){
    try{
      const asked=new URLSearchParams(location.search).get('brand');
      if(asked && BRANDS[asked]){ id=asked; try{ localStorage.setItem(KEY, asked); }catch(e){} }
      else id=localStorage.getItem(KEY);
    }catch(e){}
  }
  const B=Object.assign({ list:Object.keys(BRANDS) }, BRANDS[id] || BRANDS.homelane);
  window.SC_BRAND=B;
  if(window.SC_HEADLESS || typeof document==='undefined') return;
  // the logo, embedded once, so a quotation, presentation or drawing sheet that leaves SpaceCraft keeps it
  if(typeof fetch==='function') fetch(B.logo).then(r=>r.ok ? r.text() : null).then(t=>{ if(t){ B.logoURI='data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(t))); window.HL_LOGO_URI=B.logoURI; } }).catch(()=>{});
  // the page's own mark, name and tab icon
  function paint(){
    document.documentElement.dataset.brand=B.id;
    document.querySelectorAll('[data-brand="mark"]').forEach(i=>{ i.src=B.mark; i.alt=B.name; });
    document.querySelectorAll('[data-brand="name"]').forEach(e=>{ e.textContent=B.name; });
    const icon=document.querySelector('link[rel="icon"]'); if(icon) icon.href=B.mark;
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', paint); else paint();
})();
