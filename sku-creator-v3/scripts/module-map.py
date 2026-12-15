"""Every Nucleus module, HomeLane and DesignCafe, mapped to SKU Creator V3's constructs (PD, 10 Dec 2026: "account for the
different types of units and their categories ... a one-to-one mapping to the existing modules: here are the modules that
get baked into this structure construct, here are the modules we're not doing").

Reads Atom's module files (Catalogue Consolidation Alterego/.data/modules-{kitchen,wardrobes,other}.json: all 5,078
modules of the Nucleus dump of 6 Nov 2026, with each cabinet's box as Atom read it from Nucleus's panels) and its R2P
pieces per module (calls.json, the 12 months to 28 Nov 2026), read-only. Counts only: no cost, price or customer.

A V3 construct is a box by its kind (base, wall, tall, hung, loft, wardrobe, bed), never by room: a TV unit and a kitchen
base unit are the same base box at another depth. Each box's description (top, back, bottom, what it stands on, Gola,
corner) becomes the construct's options.

Writes .data/module-map.json and .csv (one row a module) and prints the summary.
    python3 -I scripts/module-map.py
"""
import csv, json, os, re, sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ATOM = os.environ.get('V3_ATOM', os.path.join(ROOT, '..', 'Catalogue Consolidation Alterego', '.data'))
OUT = os.path.join(ROOT, '.data')

# ---- the box's options, from Atom's box description ("full top, back, on legs, Gola channel")
def options(desc):
    t = [x.strip() for x in desc.split(',')]
    o = {'top': None, 'back': 'back', 'bottom': True, 'stands_on': None, 'gola': False, 'corner': False}
    for x in t:
        if x.endswith('top') or x.endswith('top rails'): o['top'] = x.replace(' top rails', ' rails').replace(' top', '')
        elif x == 'no back': o['back'] = 'none'
        elif x in ('back rails',): o['back'] = 'rails'
        elif x == 'no back panel': o['back'] = 'rails' if o['back'] == 'rails' else 'none'
        elif x == 'no bottom': o['bottom'] = False
        elif x == 'on legs': o['stands_on'] = 'legs'
        elif x.startswith('on a ') and x.endswith('skirting'): o['stands_on'] = 'skirting ' + x.split()[2] + ' mm'
        elif x == 'Gola channel': o['gola'] = True
        elif x == 'corner': o['corner'] = True
    return o

# ---- the construct a cabinet is built from
def construct(m):
    g, k, s = m.get('group'), m.get('kind'), m['_set']
    corner = 'corner' in (m.get('boxDesc') or '')
    if g in ('Lofts', 'Loft') or k == 'Loft': return 'Loft box'
    if g == 'Wardrobes': return 'Hung box' if k == 'Suspended' else ('Wardrobe box, corner' if corner else 'Wardrobe box')
    if g in ('Beds', 'Kids'): return 'Bed box'
    if g == 'Jaali': return 'Jaali partition'
    base = {'Base': 'Base box', 'Wall': 'Wall box', 'Tall': 'Tall box', 'Suspended': 'Hung box'}.get(k, f'{k} box')
    return base + (', corner' if corner else '')

def room(m):
    if m['_set'] == 'kitchen': return 'Kitchen'
    g, t = m.get('group'), (m.get('type') or '')
    if g in ('Wardrobes', 'Lofts'): return 'Wardrobes and lofts'
    if re.search(r'vanity', t, re.I): return 'Bathroom (vanity)'
    if g in ('Beds', 'Kids') or re.search(r'bed', t, re.I): return 'Bedroom (beds)'
    if re.search(r'study|work from home', t, re.I): return 'Study'
    if re.search(r'puja|pantheon', t, re.I): return 'Puja'
    if g == 'Jaali' or re.search(r'jaali|partition', t, re.I): return 'Partitions'
    return 'Living, storage and other rooms'

# ---- what a module that is not a cabinet is
PART = re.compile(r'filler|end panel|skirting|counter ?top|back panel|base panel|loft .*panel|side panel|chimney|open shelf|'
                  r'vertical shelf|horizontal shelve|handle board|pelmet|ripper|granite ply|curved .*panel|backing ply|rafter|'
                  r'curve shelf|box panelling|ply below granite', re.I)
DISPLAY = re.compile(r'display', re.I)
CHAMFER = re.compile(r'chamfer', re.I)
UNREAD = re.compile(r'grinder|dishwasher|storage +with|chest of drawers|base unit|wall unit|combo|study table|work desk|bookshelf|book shelves', re.I)
SITE = re.compile(r'frame (&|and) shutter|floor to ceiling|inset sliding|semi modular', re.I)
PANEL = re.compile(r'wall panel|panelling|paneling|mirror|salvis|head ?board|arch cutout|mcb|vinyasa', re.I)

# PD, 10 Dec 2026: "Let's not map to these boxes at all. We're keeping them out of the scope, the ones that had less than
# 10 homes": a live module chosen by fewer than MIN_HOMES homes last year is out of scope, never mapped to a construct
MIN_HOMES = 10

def call(m, pieces, homes=0):
    if m['status'] != 'live':
        return ('not-doing', f"Not doing: {m['status']} in Nucleus")
    if homes < MIN_HOMES:
        return ('out-of-scope', f'Out of scope: chosen by {homes} home{"" if homes == 1 else "s"} last year (fewer than {MIN_HOMES})')
    if m.get('carcass'):
        return ('built', 'In V3: built from its construct and options')
    n = f"{m.get('name') or ''} {m.get('type') or ''}"
    if DISPLAY.search(n): return ('not-doing', 'Not doing: a showroom display unit')
    if CHAMFER.search(n): return ('special', 'A special shape (open end, chamfered): a later loop')
    if SITE.search(n): return ('site', 'Fronts on a site-built frame: a later loop')
    if PART.search(n): return ('part', 'A part of the run: V3 parts library')
    if PANEL.search(n): return ('panel', 'Panelling: the living-room loop')
    if UNREAD.search(n): return ('unread', 'A cabinet whose box Atom did not read: built from its kind, box to confirm')
    return ('outside', 'Outside V3: furniture, bought or display item')

def main():
    ms = []
    for s in ('kitchen', 'wardrobes', 'other'):
        for m in json.load(open(os.path.join(ATOM, f'modules-{s}.json')))['modules']:
            m['_set'] = s; ms.append(m)
    calls = json.load(open(os.path.join(ATOM, 'calls.json')))
    pieces, homes = {}, {}
    for v in calls['sets'].values():
        for r in v.get('modules', {}).values(): pieces[r['id']] = r.get('pieces', 0) or 0; homes[r['id']] = r.get('homes', 0) or 0
    rows = []
    for m in ms:
        p = pieces.get(m['id'], 0)
        key, why = call(m, p, homes.get(m['id'], 0))
        cab = bool(m.get('carcass'))
        o = options(m.get('boxDesc') or '') if cab else None
        rows.append({
            'id': m['id'], 'code': m.get('code'), 'name': m.get('name'), 'brand': 'HL' if m['brand'] == 'HL' else 'DC',
            'status': m['status'], 'group': m.get('group'), 'kind': m.get('kind'), 'type': m.get('type'),
            'room': room(m), 'cabinet': cab, 'box': f"{m.get('group') or m.get('kind')} box: {m.get('boxDesc')}" if cab else None,
            'homes_last_year': homes.get(m['id'], 0), 'construct': (construct(m) if cab and key == 'built' else (construct({**m, 'boxDesc': ''}) + ' (box to confirm)' if key == 'unread' else None)), 'options': o if key == 'built' else None, 'pieces_last_year': p, 'call': key, 'why': why,
        })
    # a box is named by its kind, never its room (PD, 10 Dec 2026): Atom calls the living and other rooms' boxes "Storage
    # box"; a wall, tall or hung one is the kitchen's wall, tall or hung box, so it is named so and the loop that builds that
    # box takes it (11 Dec 2026). The storage base box (no legs: on W4's plinth) keeps its name, W4's. Atom's own words stay
    # in box_atom.
    for r in rows:
        r['box_atom'] = r['box']
        if r['box'] and r['box'].startswith('Storage box: ') and r['construct'] and r['construct'].split(' (')[0] in ('Wall box', 'Tall box', 'Hung box', 'Wall box, corner'):
            r['box'] = r['construct'].split(',')[0].split(' (')[0] + r['box'][len('Storage box'):]
    os.makedirs(OUT, exist_ok=True)
    json.dump({'made': __import__('datetime').date.today().isoformat(), 'source': 'Atom modules-*.json and calls.json (Nucleus dump 6 Nov 2026; R2P pieces to 28 Nov 2026)', 'rows': rows},
              open(os.path.join(OUT, 'module-map.json'), 'w'), indent=1)
    with open(os.path.join(OUT, 'module-map.csv'), 'w', newline='') as f:
        w = csv.writer(f); cols = ['id', 'code', 'name', 'brand', 'status', 'room', 'group', 'kind', 'type', 'construct', 'box', 'homes_last_year', 'pieces_last_year', 'call', 'why']
        w.writerow(cols)
        for r in rows: w.writerow([r[c] for c in cols])
    # ---- the summary
    calls_order = ['built', 'unread', 'part', 'special', 'site', 'panel', 'outside', 'out-of-scope', 'not-doing']
    for b in ('HL', 'DC'):
        R = [r for r in rows if r['brand'] == b]
        print(f'== {b}: {len(R)} modules, {sum(r["pieces_last_year"] for r in R):,} pieces last year')
        c = Counter(r['call'] for r in R); p = defaultdict(int)
        for r in R: p[r['call']] += r['pieces_last_year']
        for k in calls_order: print(f'   {k:15} {c[k]:5}  pieces {p[k]:8,}')
    print('== constructs (live cabinets, both brands)')
    cc = defaultdict(lambda: [0, 0, 0, 0, set()])
    for r in rows:
        if r['call'] != 'built': continue
        x = cc[r['construct']]; x[0 if r['brand'] == 'HL' else 1] += 1; x[2] += r['pieces_last_year']; x[3] += r['call'] == 'built'; x[4].add(r['box'])
    for k, (hl, dc, p, used, boxes) in sorted(cc.items(), key=lambda kv: -kv[1][2]):
        print(f'   {k:22} HL {hl:4}  DC {dc:4}  chosen {used:4}  box variants {len(boxes):3}  pieces {p:8,}')
    print('== rooms (live cabinets)')
    rc = defaultdict(lambda: [0, 0, 0])
    for r in rows:
        if r['call'] == 'built': x = rc[r['room']]; x[0 if r['brand'] == 'HL' else 1] += 1; x[2] += r['pieces_last_year']
    for k, (hl, dc, p) in sorted(rc.items(), key=lambda kv: -kv[1][2]): print(f'   {k:32} HL {hl:4}  DC {dc:4}  pieces {p:8,}')
    print('== homes per module last year (live modules)')
    bands = [(0, 0, 'none'), (1, 9, '1 to 9'), (10, 49, '10 to 49'), (50, 10**9, '50 or more')]
    for b in ('HL', 'DC'):
        L = [r for r in rows if r['brand'] == b and r['status'] == 'live']
        print(f'   {b}: ' + '  '.join(f"{lab}: {sum(1 for r in L if lo <= r['homes_last_year'] <= hi)}" for lo, hi, lab in bands))
        few = [r for r in L if 1 <= r['homes_last_year'] <= 9]
        print(f'      1 to 9 homes, by call: ' + ', '.join(f'{k} {v}' for k, v in Counter(r['call'] for r in few).most_common()) + f"; their pieces {sum(r['pieces_last_year'] for r in few):,} of {sum(r['pieces_last_year'] for r in L):,}")
    if '--outside' in sys.argv:
        for r in rows:
            if r['call'] == 'outside': print('   outside:', r['brand'], r['type'], '|', r['name'])

if __name__ == '__main__':
    main()
