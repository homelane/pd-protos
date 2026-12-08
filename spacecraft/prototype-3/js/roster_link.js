/* ===================== js/roster_link.js =====================
   SpaceCraft → Homebook. A design, its quote and, at R2P, its BOM become events on Homebook's ledger:
   design.version (rooms and the modules placed, at their sizes), quote.version (the money, plus the
   quote in Timeline's normalised shape so Timeline can plan from it) and bom.version. The same
   mapping runs here in the browser (the Send to Homebook button) and in Homebook's showcase script, so a
   home's history and a live send are written by one piece of code. Works without Homebook: Send
   reports that Homebook is not running and nothing else changes. */
(function (root) {
  const GST = 0.18;
  // the price version a design sent without the canvas's totals is priced by: SKU Creator's price policy (usePolicy, or
  // the catalogue's HL_POLICY in the browser), else the canvas's own constants (js/materials.js) for an older catalogue
  let POLICY = null;
  const FALLBACK = { GST_PCT: GST };   // the price policy's numbers come with the catalogue's release (not in this repository)
  const engine = () => root.SCEngine || (typeof require === 'function' ? require('../../engine/quote.js') : null);
  const SERVICE_GROUP = { falseCeiling: 'False Ceiling', painting: 'Painting', wallpaper: 'Wallpaper', lighting: 'Lighting', electrical: 'Electrical', countertop: 'Countertop' };
  const roomType = (name) => /kitchen|utility/i.test(name) ? 'kitchen' : /toilet|bath|vanity|powder/i.test(name) ? 'bathroom' : /living|dining|foyer/i.test(name) ? 'living' : /pooja/i.test(name) ? 'pooja' : /study/i.test(name) ? 'study' : /m\.?\s*bed|master|mbr/i.test(name) ? 'master_bedroom' : /bed|kbr|gbr/i.test(name) ? 'bedroom' : 'other';
  const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  const G = (name) => { try { return Function(`return typeof ${name} !== 'undefined' ? ${name} : undefined`)() } catch (e) { return root[name] } };
  const uuid = (customerId, version) => `sc-${String(customerId).toLowerCase()}-v${version}`;

  // ---- the money, as SpaceCraft's quote prices it (engine/quote.js): list → design fee → each bucket's discount, the
  //      woodwork's landing on the budget, by the one price version (PD, 21 Oct 2026: "maintain one price version across
  //      all of our applications"). A design sent without the canvas's totals (Homebook's showcase script) is priced here
  //      by the same maths, not a copy of it.
  const cats = (q) => ({ modules: { list: q.modules, payable: Math.round(q.modules * (1 - q.dMod)), discountPct: q.dMod }, appliances: { list: q.appliances, payable: Math.round(q.appliances * (1 - q.dAppl)), discountPct: q.dAppl }, services: { list: q.services, payable: Math.round(q.services * (1 - q.dHDS)), discountPct: q.dHDS }, furniture: { list: q.acceptedFurn, payable: Math.round(q.acceptedFurn * (1 - q.dLoose)), discountPct: q.dLoose }, designFee: { list: q.designFee, payable: Math.round(q.designFee * (1 - (q.dFee != null ? q.dFee : q.dAppl))), discountPct: q.dFee != null ? q.dFee : q.dAppl },
    furnishings: { list: q.furnishings || 0, payable: Math.round((q.furnishings || 0) * (1 - (q.dSoft != null ? q.dSoft : q.dLoose))), discountPct: q.dSoft != null ? q.dSoft : q.dLoose } });   // curtains and blinds: the categories add up to the payable (18 Oct 2026)
  const fromQuote = (q) => ({ categories: cats(q), modules: q.modules, appliances: q.appliances, services: q.services, furniture: q.acceptedFurn, designFee: q.designFee, list: q.listCore, payable: q.payable, discount: q.discountAmt, discountPct: q.disc, gst: q.gst, valueExGst: Math.round(q.payable / (1 + GST)) });
  function totals(rooms, budget, policy) {
    const all = rooms.flatMap((r) => r.items), amt = (i) => i.price * (i.qty || 1);
    const units = all.filter((i) => ['module', 'appliance', 'furnishing'].includes(i.kind)).map((i) => ({ price: amt(i), appliance: i.kind === 'appliance', furnishing: i.kind === 'furnishing', cost: i.cost && i.cost.full ? i.cost.full * (i.qty || 1) : null }));
    const pieces = all.filter((i) => i.kind === 'furniture').map((i) => ({ price: amt(i), accepted: true }));
    const svc = { total: sum(all.filter((i) => i.kind === 'service'), amt) };
    const q = engine().totals({ units, pieces, svc, recSvc: { total: 0 }, budgetTyped: budget || 0, strictness: 0.5, policy: policy || POLICY || G('HL_POLICY') || null }, FALLBACK);
    return fromQuote(q);
  }

  // ---- design.version: the rooms and the modules placed, at their sizes, with their catalogue codes (a loft made to
  //      width, or a closure made to its loft, carries its SKU's code and keeps SpaceCraft's id as module) and, from the
  //      canvas, what each costs us (cost: { make, deliver, full, kind, est }, ex GST), so Homebook takes the margin unit by unit,
  //      and the finish the designer put on it (finish: { key, name, family, shade, gloss, glass, style }; 17 Oct 2026), which
  //      Homebook reads against the one catalogue (its hl-catalogue.js); materials stays the catalogue's default line
  function designEvent({ version, rooms, catalogueVersion, note }) {
    return { type: 'design.version', data: {
      version, catalogueVersion: catalogueVersion || 'HL Nucleus 2026.10', note: note || null,
      // the release it is priced on (16 Oct 2026): the one the design keeps its prices from (js/kept_prices.js, 22 Oct 2026)
      catalogueRelease: (root.SCKeep && root.SCKeep.release && root.SCKeep.release()) || (root.HL_CATALOGUE && root.HL_CATALOGUE.release && root.HL_CATALOGUE.release.id) || null,
      rooms: rooms.map((r) => ({ room: r.room, modules: r.items.filter((i) => i.kind === 'module').map((i) => ({ ...(i.uid ? { uid: i.uid } : {}), module: i.module || i.code, code: i.code, sku: i.sku || null, label: i.name, group: i.group || null, w: i.w || null, h: i.h || null, d: i.d || null, qty: i.qty || 1, price: i.price, materials: i.materials || null, ...(i.finish ? { finish: i.finish } : {}), ...(i.cost ? { cost: i.cost } : {}), ...(i.disc != null ? { disc: i.disc } : {}) })) })).filter((r) => r.modules.length),
    } };
  }

  // ---- the quote in Timeline's normalised shape (quote.v1): rooms → sections → groups → items
  function normaliseQuote({ customerId, customerName, property, designer, version, rooms, t, createdAt }) {
    const section = (kind, name, items, groupOf) => {
      if (!items.length) return null;
      const groups = {};
      items.forEach((i, n) => { const g = groupOf(i); (groups[g] = groups[g] || []).push({ id: `v${version}-${i.code || 'x'}-${n}`, name: i.name, price: Math.round(i.price * (i.qty || 1)), qty: i.qty || 1, unit: i.unit || 'no', tags: i.tags || [], carcass: i.carcass || (i.kind === 'module' ? { material: 'BWR Plywood', colour: 'Frosty White' } : undefined), shutter: i.shutter ? { raw: i.shutter } : undefined, dims: i.w ? { w: i.w, d: i.d, h: i.h } : undefined, productCode: i.code || undefined }); });
      return { kind, name, groups: Object.entries(groups).map(([g, list]) => ({ name: g, category: name, subcategory: null, total: sum(list, (x) => x.price), items: list })) };
    };
    const qRooms = rooms.map((r) => {
      const secs = [
        section('fitted', 'Fitted Furniture', r.items.filter((i) => i.kind === 'module'), (i) => i.group || 'Modules'),
        section('appliances', 'Appliances', r.items.filter((i) => i.kind === 'appliance'), (i) => i.group || 'Appliances'),
        section('services', 'Services', r.items.filter((i) => i.kind === 'service'), (i) => SERVICE_GROUP[i.service] || i.group || 'Services'),
        section('loose', 'Loose Furniture', r.items.filter((i) => i.kind === 'furniture'), (i) => i.group || 'Loose Furniture'),
        section('furnishings', 'Furnishings', r.items.filter((i) => i.kind === 'furnishing'), (i) => i.group || 'Curtains and blinds'),   // curtains and blinds
      ].filter(Boolean);
      return { name: r.room, type: roomType(r.room), total: sum(r.items, (i) => i.price * (i.qty || 1)), sections: secs };
    });
    const pay = (stage, pct) => ({ stage, woodwork: { cumulativePct: pct, amount: Math.round(t.payable * pct / 100) }, decor: { cumulativePct: pct, amount: 0 }, total: Math.round(t.payable * pct / 100) });
    return {
      schema: 'quote.v1', source: { kind: 'spacecraft', version }, customerId, quoteUuid: uuid(customerId, version), versionLabel: `SpaceCraft v${version}`, createdAt: createdAt || null,
      customerName, property: property || null, designer: designer || null, relationshipManagers: [], priceVersion: 'HL 2026.10', validTill: null, status: 'emailed',
      summary: {
        rooms: qRooms.map((r) => { const its = rooms.find((x) => x.room === r.name).items; const k = (kind) => sum(its.filter((i) => i.kind === kind), (i) => i.price * (i.qty || 1)); return { name: r.name, modules: k('module'), accessories: 0, appliances: k('appliance'), services: k('service'), furniture: k('furniture'), total: r.total }; }),
        fee: t.designFee, subTotal: t.list, discount: t.discount, payable: t.payable, totalQuoteValue: t.list, totalDiscount: t.discount, finalQuoteValue: t.payable, gst: t.gst,
        categories: t.categories || null,
      },
      // the woodwork at its own discount (the quote's modular category), not the whole quote's blended one
      woodwork: { gross: t.modules, payable: t.categories && t.categories.modules ? t.categories.modules.payable : Math.round(t.modules * (t.payable / Math.max(1, t.list))) },
      payments: [pay('Book Order', 10), pay('Design Validation', 20), pay('Production Start', 50), pay('Delivery of Materials', 100)],
      rooms: qRooms,
      checks: { rooms: qRooms.map((r) => ({ room: r.name, printed: r.total, parsed: r.total, diff: 0, ok: true })), allRoomsReconcile: true, warnings: [] },
    };
  }
  function quoteEvent(input) {
    const t = input.totals || totals(input.rooms, input.budget, input.policy);
    return { type: 'quote.version', data: { version: input.version, designVersion: input.version, value: t.valueExGst, discount: Math.round(t.discount / (1 + GST)), status: 'emailed', quote: normaliseQuote({ ...input, t }),
      ...(input.overview ? { overview: input.overview } : {}) } };   // the two-level quote by room (js/quote_summary.js SCQuote.rooms), which the customer app leads with
  }
  // ---- bom.version at R2P: the records the factory will cut, from the modules placed
  function bomEvent({ version, designVersion, rooms }) {
    const mods = rooms.flatMap((r) => r.items.filter((i) => i.kind === 'module'));
    return { type: 'bom.version', data: { version: String(version), designVersion, source: 'spacecraft', records: sum(mods, (m) => 14 + Math.round(((m.w || 600) * (m.h || 720)) / 60000)), fileStatus: 'accepted', modules: mods.length } };
  }

  // ---- the browser: read the canvas as it stands
  function fromCanvas() {
    const byRoom = {};
    const items = (root.HL_CATALOGUE && root.HL_CATALOGUE.items) || [];
    const layer = G('layer'), MODULES = G('MODULES') || {}, roomOf = G('roomOf'), computeServices = G('computeServices'), quoteTotals = G('quoteTotals'), moduleCost = G('moduleCost');
    if (!layer) throw new Error('No canvas to read.');
    const put = (room, it) => (byRoom[room] = byRoom[room] || []).push(it);
    // the finish on a unit: its key in FINISHES, the name the designer saw, its finish family and sheet shade, gloss or glass, the style it came from
    const FIN = G('FINISHES') || {};
    const finishOf = (g) => {
      const k = g.getAttr('finish'), F = k && FIN[k];
      if (!k) return null;
      return F ? { key: k, name: F.n || k, family: F.fcode || null, shade: F.code || null, gloss: !!F.gloss, glass: !!(F.glass || F.mirror), style: F.styleName || null } : { key: k, name: k };
    };
    let at = 0;   // the order the quote takes the units in (quoteTotals: layer.find('.modular'))
    layer.find('.modular').forEach((g) => {
      // a loft made to width or a closure made to its loft is its SKU's (def.hl), under its own SpaceCraft id
      const mt = g.getAttr('modType'), def = MODULES[mt] || {}, hl = def.hl || items.find((x) => x.id === mt) || {};
      const room = roomOf(g) ? roomOf(g).getAttr('roomLabel') : 'Other';
      const ft = (v) => Math.round((v || 0) * 304.8);
      // curtains and blinds are furnishings (quoted at the loose discount, js/hl_complete.js), not woodwork to cut
      const appliance = ['hob', 'sink', 'chimney'].includes(def.d2), furnishing = def.d2 === 'hlcurtain', c = !appliance && !furnishing && typeof moduleCost === 'function' ? moduleCost(g) : null;
      // SpaceCraft's own tops over a run (the kitchen's counter, a vanity's, a TV unit's: js/hl_catalogue.js, priced by the
      // running foot) are no catalogue unit: HomeLane's quotes carry them as a Countertop line, so Send gives Homebook that
      // (PD, 6 Dec 2026, the fix loop: Homebook's catalogue doesn't know hlCounter). It keeps its place in the quote's order
      // of units (the discounts are counted over them, engine/quote.js unitDisc)
      if (def.kind === 'run' && !def.hl && ['hlslab', 'hlvtop', 'hlboard'].includes(def.d2)) {
        put(room, { _at: at++, top: true, kind: 'service', service: 'countertop', code: mt, name: def.n || 'Counter top', group: 'Countertop', w: ft(g.getAttr('wft')), d: ft(g.getAttr('dft') || def.depthFt), h: ft(g.getAttr('hft') || def.heightFt), qty: 1, price: g.getAttr('price') || 0, unit: 'run', cost: c || undefined });
        return;
      }
      put(room, { _at: at++, kind: appliance ? 'appliance' : furnishing ? 'furnishing' : 'module', uid: g.getAttr('uid') || undefined, code: hl.code || mt, module: hl.code && hl.id !== mt ? mt : undefined, sku: hl.sku_id || null, name: hl.name || def.n || mt, group: hl.group || null, w: ft(g.getAttr('wft')), d: ft(g.getAttr('dft')), h: ft(g.getAttr('hft') || def.heightFt), qty: 1, price: g.getAttr('price') || 0, materials: hl.materials || null, finish: appliance ? undefined : finishOf(g) || undefined, cost: c || undefined });
    });
    layer.find('.sku').forEach((g) => { if (g.getAttr('accepted')) put(roomOf(g) ? roomOf(g).getAttr('roomLabel') : 'Living', { kind: 'furniture', code: g.getAttr('skuId'), name: g.getAttr('skuName'), price: g.getAttr('price') || 0, qty: 1 }); });
    if (typeof computeServices === 'function') {
      const sv = computeServices();
      for (const [cat, v] of Object.entries(sv.cats || {})) if (v > 0) put('Living', { kind: 'service', service: cat, code: cat, name: SERVICE_GROUP[cat] || cat, price: v, qty: 1, unit: 'flat' });
    }
    const q = typeof quoteTotals === 'function' ? quoteTotals() : null;
    // each unit's own discount (the quote holds the margin floor unit by unit, engine/quote.js unitDisc): the quote's
    // woodwork units are the canvas's modular units in the same order, less appliances and furnishings
    if (q && Array.isArray(q.unitDisc)) Object.values(byRoom).flat().filter((it) => it.kind === 'module' || it.top)
      .sort((a, b) => a._at - b._at).forEach((it, i) => { if (q.unitDisc[i] != null) it.disc = Math.round(q.unitDisc[i] * 1e4) / 1e4; });
    Object.values(byRoom).flat().forEach((it) => { delete it._at; delete it.top; });
    const rooms = Object.entries(byRoom).map(([room, list]) => ({ room, items: list }));
    const t = q ? fromQuote(q) : totals(rooms, null);
    return { rooms, totals: t };
  }

  const RosterLink = {
    /** the price version a design sent without the canvas's totals is priced by (the catalogue's pricing_policy) */
    usePolicy(p) { POLICY = p || null; },
    url: root.ROSTER_LEDGER || root.ROSTER_URL || 'http://127.0.0.1:5280', // Homebook's sandbox ledger
    totals, designEvent, quoteEvent, bomEvent, normaliseQuote, uuid, fromCanvas,
    // the events for one send: a design version and the quote generated from it, one to one
    eventsFor(input) { return [designEvent(input), quoteEvent(input)]; },
    // the customer app's overview of the canvas as it stands: rooms and the home decor services (js/quote_summary.js); every Send carries it
    overview() { const Q = root.SCQuote; try { return Q ? (typeof Q.overview === 'function' ? Q.overview() : typeof Q.rooms === 'function' ? Q.rooms() : null) : null } catch (e) { return null } },
    async nextVersion(customerId) {
      const r = await fetch(`${this.url}/api/orders/${encodeURIComponent(customerId)}/events`).then((x) => (x.ok ? x.json() : { events: [] }));
      return (r.events || []).filter((e) => e.type === 'design.version').reduce((m, e) => Math.max(m, e.data.version || 0), 0) + 1;
    },
    async post(customerId, events) {
      const out = [];
      for (const ev of events) {
        const r = await fetch(`${this.url}/api/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: customerId, source: 'spacecraft', event: ev }) }).then((x) => x.json());
        out.push(r);
        if (!r.ok) break;
      }
      return out;
    },
    // the button: read the canvas, number the version, send design and quote
    async send(customer) {
      if (root.SC_DEPLOY && root.SC_DEPLOY.homebook === false) return { ok: false, reason: 'Homebook is not connected to this SpaceCraft.' }   // the deployed build
      const id = customer && (customer.rosterId || (root.ROSTER_IDS && root.ROSTER_IDS[customer.key]));
      if (!id) return { ok: false, reason: 'This customer is not a Homebook home yet.' };
      try {
        const version = await this.nextVersion(id);
        const { rooms, totals: t } = fromCanvas();
        if (!rooms.length) return { ok: false, reason: 'Nothing placed to send.' };
        const sf = customer.salesforce || {};
        const overview = this.overview()
        const r = await this.post(id, this.eventsFor({ customerId: id, customerName: customer.name, property: { name: sf.project, config: sf.config, city: 'Bengaluru' }, designer: customer.designer, version, rooms, totals: t, overview, note: 'Sent from SpaceCraft' }));
        const bad = r.find((x) => !x.ok);
        return bad ? { ok: false, reason: bad.reason } : { ok: true, id, version, value: t.valueExGst, modules: sum(rooms, (x) => x.items.filter((i) => i.kind === 'module').length) };
      } catch (e) { return { ok: false, reason: e instanceof TypeError && /fetch/i.test(e.message) ? 'Homebook is not running on this machine (npm run sandbox in OMS Alterego/oms-console/server).' : e.message }; }
    },
  };
  root.RosterLink = RosterLink;
  if (typeof module !== 'undefined' && module.exports) module.exports = RosterLink;
})(typeof window !== 'undefined' ? window : globalThis);
