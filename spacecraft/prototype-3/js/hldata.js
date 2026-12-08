/* ===================== HLData — data access layer =====================
   The seam between the engine and its data (catalogue, modular kit, rate card,
   personas). Today the data ships as lightweight, pre-loaded data/ scripts that
   register here — which works from file:// with no server. To serve the data
   from a real API instead, set config.source='api' + apiBase and the same
   globals get hydrated by fetch(); the engine code never changes.

   This keeps the page shell light and the data swappable, so new catalogue
   items, rate cards, rules and personas can ship (or be fetched) without
   touching the ~2k-line engine. */
window.HLData = {
  config: { source: 'embedded', apiBase: '' },   // served: { source:'api', apiBase:'https://api.homelane.com/spacecraft' }
  sets: {},
  register(key, obj){ this.sets[key] = obj; return obj; },
  list(){ return Object.keys(this.sets); },

  // API path (served deployments only): fetch each dataset and hydrate the globals the engine reads.
  // In embedded mode this is a no-op because the data/ scripts already defined the globals synchronously.
  async boot(){
    if(this.config.source !== 'api') return true;
    const base = this.config.apiBase.replace(/\/$/, '');
    const get = async p => { const r = await fetch(base + p); if(!r.ok) throw new Error('HLData ' + p + ' → ' + r.status); return r.json(); };
    const [catalogue, personas] = await Promise.all([ get('/catalogue'), get('/personas') ]);
    // hydrate the same names the engine uses (bare identifiers fall back to these window props)
    window.SKU_META = catalogue.SKU_META; window.CAT_ORDER = catalogue.CAT_ORDER;
    window.CUSTOMERS = personas.CUSTOMERS; window.CUSTOMER_ORDER = personas.CUSTOMER_ORDER;
    this.register('catalogue', catalogue); this.register('personas', personas);
    // modules + ratecard follow the same pattern once those datasets are served.
    return true;
  }
};
