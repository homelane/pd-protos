# Base Unit Lab: the export's data as a workbook the team can sort and filter (scripts/export.mjs writes
# .data/export/base-unit-lab-data.json first). Sheets: Read me, Ways of drilling, Configurations, Side panels today,
# Holes today, The one panel, Grid fit, Every system and inside, Every carcass type, Rulebook. Homes, pieces, codes and
# sizes only: no cost or price.
import json, os, site, sys
try:
    import openpyxl
except ImportError:  # python3 -I leaves out the user's site-packages, where openpyxl is installed
    sys.path.append(site.getusersitepackages())
    import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, '.data', 'export')
with open(os.path.join(OUT, 'base-unit-lab-data.json'), encoding='utf-8') as f:
    D = json.load(f)

HEAD, FILL, WRAP, TOP = Font(bold=True, color='FFFFFF'), PatternFill('solid', fgColor='3D4A5C'), Alignment(wrap_text=True, vertical='top'), Alignment(vertical='top')


def sheet(wb, title, rows, widths=None, wrap=()):
    ws = wb.create_sheet(title)
    if not rows:
        ws.append(['(none)'])
        return ws
    head = list(rows[0].keys())
    ws.append(head)
    for c in ws[1]:
        c.font, c.fill, c.alignment = HEAD, FILL, WRAP
    ws.row_dimensions[1].height = 45
    for r in rows:
        ws.append([r.get(k) for k in head])
    for i, k in enumerate(head, 1):
        ws.column_dimensions[get_column_letter(i)].width = (widths or {}).get(k, max(10, min(24, len(k) + 2)))
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.alignment = WRAP if head[c.column - 1] in wrap else TOP
    ws.freeze_panes = 'B2'
    ws.auto_filter.ref = ws.dimensions
    return ws


wb = openpyxl.Workbook()
ws = wb.active
ws.title = 'Read me'
T = D['totals']
lines = [
    ('One box and a set of rules: the standard kitchen base unit', Font(bold=True, size=14)),
    (D['context'], None), ('', None),
    (D['answer'], Font(bold=True)), ('', None),
    ('What was counted', Font(bold=True)),
    (f"{T['configs']} configurations: every front layout homes chose on the standard base box last year ({T['layouts']} layouts), in handle, G-profile and Gola, at the fronts Nucleus draws today; a door alone across the box counted hinged left and hinged right; double-wall drawers, nothing inside a shutter.", None),
    (f"The standard box carries {T['standardPieces']:,} of the {T['pieces']:,} kitchen base pieces taken to R2P last year by {T['homes']:,} homes; the same two sides with a choice of top, bottom and back carry {T['familyPieces']:,}.", None),
    ('', None),
    ('How to read it', Font(bold=True)),
    ('A side panel is a drilling and a cut together, read as it is fitted. A board is drilled on one face and banded on its front edge, so it serves the other side only turned top to bottom: a left and a right side drilled as mirror images are two panels.', None),
    ('Holes are given in mm: u from the panel\'s front edge, v up from its bottom edge, on its inner face.', None),
    (f"On the one panel, each hinge and runner takes the nearest line of a 32 mm grid from {T['gridFrom']} mm up; the most any moves is {T['maxMove']} mm (sheet Grid fit).", None),
    ('', None),
    ('Sheets', Font(bold=True)),
    ('Ways of drilling: the side panels each needs. Configurations: each configuration, its fronts, hinges, runner rows and the panel letters each way. Side panels today and Holes today: every panel drilled as each unit needs it, and its holes. The one panel: its holes. Grid fit: where each hinge and runner lands on it. Every system and inside, Every carcass type, Rulebook: the rest.', None),
    ('Check before machining: hole positions are SKU Creator V2\'s typical System 32 positions, not a CID or a hardware maker\'s template; the rulebook marks every assumed number.', Font(bold=True)),
]
for text, font in lines:
    ws.append([text])
    if font:
        ws.cell(row=ws.max_row, column=1).font = font
ws.column_dimensions['A'].width = 130
for row in ws.iter_rows():
    for c in row:
        c.alignment = WRAP

LONG = {'What it means', 'Used by', 'What', 'Configurations counted', 'What would make it the standard box', 'What the source means', 'The box', 'Fronts (mm high)', 'Front layout', 'How the side panels are drilled'}
W = {'What it means': 70, 'Used by': 100, 'What': 34, 'Configurations counted': 60, 'What would make it the standard box': 70, 'What the source means': 70, 'The box': 44, 'Fronts (mm high)': 30, 'Front layout': 28, 'How the side panels are drilled': 34, 'Hole': 30, 'Rule': 34, 'Nucleus code followed': 22}
for title, key in [('Every height', 'heights'), ('Ways of drilling', 'strategies'), ('Configurations', 'configurations'), ('Side panels today', 'panelsToday'), ('Holes today', 'holesToday'), ('The one panel', 'holesOne'), ('Grid fit', 'gridFit'), ('Every system and inside', 'sensitivity'), ('Every carcass type', 'coverage'), ('Rulebook', 'rules')]:
    sheet(wb, title, D[key], W, wrap=LONG)

path = os.path.join(OUT, 'base-unit-lab.xlsx')
wb.save(path)
print(json.dumps({'msg': 'workbook', 'file': os.path.relpath(path, ROOT), 'sheets': len(wb.sheetnames)}))
