# Project Atom: the kitchen base rules file (PD, 4 Dec 2026: "put together the rules file and do a carcase-level count ...
# For the kitchen base units only"). The same content as .data/base-units-carcass.json (src/carcass.mjs, npm run carcass),
# as a workbook a person can sort and filter: what this is and the count (Read me), one row per carcass type, one row per
# rule (a front layout on a carcass type, with the settings today's units take it in), and one row per code, which rule
# makes it. Codes, counts and sizes only: no cost, price or customer.
#   npm run carcass        (writes .data/export/kitchen-base-rules.xlsx)
import datetime, json, os, site, sys
try:
    import openpyxl
except ImportError:  # python3 -I leaves out the user's site-packages, where openpyxl is installed
    sys.path.append(site.getusersitepackages())
    import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, '.data')
OUT = os.path.join(DATA, 'export', 'kitchen-base-rules.xlsx')

with open(os.path.join(DATA, 'base-units-carcass.json'), encoding='utf-8') as f:
    R = json.load(f)
CODE = {u['id']: u for u in R['units']}
RULE = {r['id']: r for r in R['rules']}

HEAD = Font(bold=True, color='FFFFFF')
FILL = PatternFill('solid', fgColor='3D4A5C')
TITLE = Font(bold=True, size=14)
WRAP = Alignment(wrap_text=True, vertical='top')
TOP = Alignment(vertical='top')


def words(tally, total=None):
    """[['on legs', 204], ...] as 'on legs 204, no plinth 32'"""
    return ', '.join(f'{k} {n}' for k, n in tally) if tally else ''


def span(r):
    return '' if not r else (f'{r[0]}' if r[0] == r[1] else f'{r[0]} to {r[1]}')


def table(ws, head, rows, widths, wrap=()):
    ws.append(head)
    for c in ws[1]:
        c.font, c.fill, c.alignment = HEAD, FILL, WRAP
    for row in rows:
        ws.append(row)
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.alignment = WRAP if c.column in wrap else TOP
    ws.freeze_panes = 'B2'
    ws.auto_filter.ref = ws.dimensions


wb = openpyxl.Workbook()

# ---------- Read me
ws = wb.active
ws.title = 'Read me'
L, C = R['levels'], R['combos']
made = R['made'][:10]
lines = [
    ('Kitchen base units: carcass types and rules', TITLE),
    (f'Made {made} from the catalogue Atom holds (Nucleus) and last year\'s R2P quotes. A working file from Project Atom: a proposal to look at, not a decision.', None),
    ('', None),
    ('What this is', Font(bold=True)),
    ('A carcass type is the box alone: its sides, top, bottom and back, read from each unit\'s own construction in Nucleus. What sits inside it (partitions, shelves, drawer boxes, a blind corner\'s panel) and on its face (the front layout) do not change the type, nor do its settings: the plinth, how the box is built, how it opens, its hand and its size.', None),
    ('A rule is one front layout on one carcass type, with the settings and widths today\'s units take it in. Every code in the catalogue is one rule at one set of settings, so the rules make today\'s catalogue and nothing more.', None),
    ('', None),
    ('The count', Font(bold=True)),
    (f'Codes in the catalogue: {L["codes"]["n"]:,} ({L["codes"]["used"]:,} used in an R2P home last year)', None),
    (f'Constructions Nucleus writes (the same panel formulas): {L["constructions"]["n"]:,} ({L["constructions"]["used"]:,} used)', None),
    (f'Box families (the same box within 20 mm, on the same plinth; Module Analytics): {L["families"]["n"]:,} ({L["families"]["used"]:,} used)', None),
    (f'Carcass types (the same sides, top, bottom and back): {L["types"]["n"]:,} ({L["types"]["used"]:,} used)', None),
    (f'Rules (a front layout on a carcass type): {L["rules"]["n"]:,} ({L["rules"]["used"]:,} used)', None),
    (f'Configured units (a rule at one set of settings; codes that differ only by brand, version or name fold in): {L["configured"]["n"]:,} ({L["configured"]["used"]:,} used)', None),
    ('', None),
    ('How many homes the carcass types serve in full', Font(bold=True)),
    ('The types in order of homes; a home is served in full when every base unit it had at R2P is on one of the types so far.', None),
]
for text, font in lines:
    ws.append([text])
    if font:
        ws.cell(row=ws.max_row, column=1).font = font
for s in R['served']:
    t = next(x for x in R['types'] if x['id'] == s['type'])
    ws.append([f'{s["n"]} type{"s" if s["n"] > 1 else ""} (to {t["id"]}, {t["name"]}): {s["homes"]:,} of {R["homes"]:,} homes, {100 * s["homes"] / max(1, R["homes"]):.1f}%'])
st = R['steps']
for text, font in [
    ('', None),
    ('How far the rules would open the catalogue', Font(bold=True)),
    (f'Today: {C["today"]:,} configured units.', None),
    (f'If each rule\'s settings were free (any of its openings, plinths, builds and hands together): {C["rules"]:,}.', None),
    (f'If any front layout on a carcass type took any setting that type takes (hand aside): {C["open"]:,}.', None),
    ('', None),
    ('Widths homes ordered', Font(bold=True)),
    (f'Of {st["pieces"]:,} base unit pieces on last year\'s R2P quotes: {100 * st["x50"] / st["pieces"]:.1f}% at a multiple of 50 mm, {100 * st["x10"] / st["pieces"]:.1f}% at another multiple of 10 mm, {100 * st["x5"] / st["pieces"]:.1f}% at another multiple of 5 mm, {100 * st["other"] / st["pieces"]:.2f}% at any other width.', None),
    ('', None),
    ('Drilling', Font(bold=True)),
    ('Each carcass type lists how many different side panel drillings its units take: the box\'s own joints (cams, bolts and dowels, with those of a fixed shelf or a blind panel inside), what the fronts add (hinge plates, runners) and shelf pins. What the fronts add follows from the front layout and its settings; the box\'s joints follow from how Nucleus writes the box (its construction) and the width.', None),
    ('', None),
    ('Read with care', Font(bold=True)),
] + [(n, None) for n in R['notes']] + [
    ('', None),
    ('Sheets', Font(bold=True)),
    ('Carcass types: one row per type. Rules: one row per front layout on a type, with its settings and the codes it makes. Codes: every code, its type and rule.', None),
    ('Sources: the Nucleus catalogue Atom holds (its kitchen set); Module Analytics\' construction of each module from Nucleus\'s formulas and its parts and drilling (SKU Creator V2\'s generator); last year\'s R2P quotes (homes and pieces); Project Atom\'s minimum set at its starting rules (every home served).', None),
]:
    ws.append([text])
    if font:
        ws.cell(row=ws.max_row, column=1).font = font
ws.column_dimensions['A'].width = 140
for row in ws.iter_rows():
    for c in row:
        c.alignment = WRAP

# ---------- Carcass types
ws = wb.create_sheet('Carcass types')
rows = []
for t in R['types']:
    rows.append([
        t['id'], t['name'], t['describe'], len(t['codes']), t['used'], t['homes']['HL'], t['homes']['DC'], t['homes']['all'], t['kept'],
        t['looks'], t['usedRules'], words(t['uses']), words(t['opening']), words(t['plinth']), words(t['build']), words(t['hand']),
        span(t['w']), span(t['h']), span(t['d']), words(t['inside']), t['constructions'], t['families'],
        t['drill']['box'], t['drill']['fronts'], t['drill']['shelves'], t['combos']['today'], t['combos']['rules'], t['combos']['open'],
        CODE[t['lead']]['code'],
    ])
table(ws, ['Type', 'Name', 'The box', 'Codes', 'Codes used last year', 'Homes, HomeLane', 'Homes, DesignCafe', 'Homes, both', 'Codes the minimum set keeps',
           'Front layouts (rules)', 'Rules used last year', 'What its units are for', 'How they open', 'Plinth', 'How the box is built', 'Hand',
           'Width, mm', 'Height, mm', 'Depth, mm', 'What is inside', 'Constructions in Nucleus', 'Box families',
           'Side drillings: box joints', 'Side drillings: what fronts add', 'Side drillings: shelf pins', 'Configured units today', 'If each rule\'s settings were free', 'If any front layout took any setting',
           'Most used code'], rows,
      [6, 34, 48, 8, 9, 10, 10, 10, 10, 10, 10, 34, 30, 34, 32, 22, 12, 12, 12, 40, 12, 10, 11, 11, 11, 11, 11, 11, 16], wrap={2, 3, 12, 13, 14, 15, 16, 20})

# ---------- Rules
ws = wb.create_sheet('Rules')
TYPE = {t['id']: t for t in R['types']}
rows = []
for r in R['rules']:
    codes = sorted((CODE[i] for i in r['codes']), key=lambda u: -(u['homes']['HL'] + u['homes']['DC']))
    rows.append([
        r['id'], r['type'], TYPE[r['type']]['name'], f'Look {r["lookN"]}: {r["label"]}' if r['lookN'] else r['label'], words(r['uses']),
        words(r['opening']), words(r['plinth']), words(r['build']), words(r['hand']), span(r['w']),
        ', '.join(f'{w} ({p:,})' for w, p in r['widths']), span(r['h']), span(r['d']),
        len(r['codes']), r['used'], r['homes']['HL'], r['homes']['DC'], r['homes']['all'], r['kept'], r['combos']['today'], r['combos']['allowed'],
        ', '.join(u['code'] for u in codes),
    ])
table(ws, ['Rule', 'Type', 'Carcass', 'Front layout', 'What for', 'How it opens', 'Plinth', 'How the box is built', 'Hand', 'Width, mm',
           'Widths homes ordered (pieces)', 'Height, mm', 'Depth, mm', 'Codes', 'Codes used last year', 'Homes, HomeLane', 'Homes, DesignCafe', 'Homes, both',
           'Codes the minimum set keeps', 'Configured units today', 'If its settings were free', 'Codes it makes (most used first)'], rows,
      [8, 6, 30, 30, 26, 28, 30, 30, 20, 12, 34, 11, 11, 8, 9, 10, 10, 10, 10, 10, 10, 80], wrap={3, 4, 5, 6, 7, 8, 11, 22})

# ---------- Codes
ws = wb.create_sheet('Codes')
rows = []
for u in sorted(R['units'], key=lambda u: (int(u['type'][1:]), [int(x) for x in u['rule'].split('.')[1:]], -(u['homes']['HL'] + u['homes']['DC']))):
    r = RULE[u['rule']]
    w, h, d = u['w'] or [None, None], u['h'] or [None, None], u['d'] or [None, None]
    rows.append([
        u['code'], u['name'], u['brand'], u['type'], u['rule'], f'Look {r["lookN"]}: {r["label"]}' if r['lookN'] else r['label'], u['use'], u['opening'], u['plinth'], u['build'],
        {'L': 'left', 'R': 'right'}.get(u['hand'], ''), w[0], w[1], h[0], h[1], d[0], d[1], u['inside'], u['construction'],
        u['homes']['HL'], u['homes']['DC'], u['pieces'], 'yes' if u['kept'] else '',
    ])
table(ws, ['Code', 'Name', 'Brand', 'Type', 'Rule', 'Front layout', 'What for', 'How it opens', 'Plinth', 'How the box is built', 'Hand',
           'Width from, mm', 'Width to, mm', 'Height from, mm', 'Height to, mm', 'Depth from, mm', 'Depth to, mm', 'What is inside', 'Construction in Nucleus',
           'Homes, HomeLane', 'Homes, DesignCafe', 'Pieces', 'Kept in the minimum set'], rows,
      [26, 44, 7, 6, 7, 28, 13, 11, 20, 14, 7, 9, 9, 9, 9, 9, 9, 26, 44, 10, 10, 9, 10], wrap={2})

os.makedirs(os.path.dirname(OUT), exist_ok=True)
wb.save(OUT)
print(json.dumps({'msg': 'kitchen base rules file', 'file': os.path.relpath(OUT, ROOT), 'types': len(R['types']), 'rules': len(R['rules']), 'codes': len(R['units'])}))
