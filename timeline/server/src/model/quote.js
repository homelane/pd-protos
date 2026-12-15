// The normalised Quote shape shared by every quote source (mock store, PDF upload, later the SpaceCraft API).
//
// Quote {
//   schema: 'quote.v1', source, customerId, quoteUuid, versionLabel?, createdAt?, customerName,
//   property { name, config, bhk, address, city }, designer, priceVersion, validTill, status,
//   summary { rooms[], fee, subTotal, discount, payable, totalQuoteValue, totalDiscount, finalQuoteValue, gst },
//   woodwork { gross, payable },           // Modules + Accessories, before and after discount
//   payments [{ stage, woodwork { cumulativePct, amount }, decor { cumulativePct, amount }, total }],
//   rooms [{ name, type, total, sections [{ kind: fitted|loose|appliances|services, groups [{ name, category,
//            subcategory, total, items [{ id, name, price, qty, unit, tags[], carcass?, shutter?, dims?,
//            brand?, productCategory?, productCode?, children?[], internals?[] }] }] }] }],
//   checks { rooms [{ room, printed, parsed, ok }], allRoomsReconcile, warnings[] }
// }
//
// The ID printed on the quote (e.g. Ben-T-3020000099) is the Customer ID. It is not the lead ID.

const CITY_CODES = {
  ben: 'Bengaluru', blr: 'Bengaluru', hyd: 'Hyderabad', mum: 'Mumbai', che: 'Chennai', pun: 'Pune',
  kol: 'Kolkata', ncr: 'NCR', del: 'NCR', gur: 'NCR', noi: 'NCR', ahm: 'Ahmedabad', jai: 'Jaipur',
  koc: 'Kochi', luc: 'Lucknow', mys: 'Mysore', nag: 'Nagpur', vij: 'Vijayawada', viz: 'Vizag',
  coi: 'Coimbatore', bhu: 'Bhubaneshwar', ran: 'Ranchi', sur: 'Surat', mad: 'Madurai', tri: 'Trichy', sal: 'Salem',
};

export function cityFromCustomerId(customerId, address) {
  const code = String(customerId || '').split('-')[0].toLowerCase();
  if (CITY_CODES[code]) return CITY_CODES[code];
  const hit = Object.values(CITY_CODES).find((c) => new RegExp(`\\b${c}\\b`, 'i').test(address || ''));
  return hit ?? null;
}

// Room names are free text in SpaceCraft ("KBR", "Walkin - Altus", "SERV-TOILET"). Map to a coarse type.
const ROOM_RULES = [
  [/kitchen|utility/i, 'kitchen'],
  [/vanity|toilet|bath|washbasin|powder/i, 'bathroom'],
  [/living|dining|foyer|family/i, 'living'],
  [/pooja|puja|mandir/i, 'pooja'],
  [/balcony/i, 'balcony'],
  [/study|office|wfh/i, 'study'],
  [/walk-?in|dresser/i, 'walkin'],
  [/\bmbr\b|master/i, 'master_bedroom'],
  [/\b(kbr|cbr|gbr)\b|bed|kids|guest|child/i, 'bedroom'],
];

export function normaliseRoom(name) {
  for (const [re, type] of ROOM_RULES) if (re.test(name)) return type;
  return 'other';
}

export function allItems(quote) {
  const out = [];
  for (const room of quote.rooms) for (const section of room.sections) for (const group of section.groups) {
    for (const item of group.items) out.push({ item, room, section, group });
  }
  return out;
}
