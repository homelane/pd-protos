# Nucleus Pricing: reads DesignCafe's Nucleus price export (Excel workbooks PD published on 30 Nov 2026) read-only with
# openpyxl and prints every sheet as JSON: { files: [{ file, sheet, title, header, rows }] }. Row 1 of each sheet is its
# title, row 2 its header; blank rows are left out. It never runs anything from the folder: snapshot.mjs runs it as
# `python3 -I src/dc_read.py <folder>` from this project (isolated: no script folder, current folder or PYTHON* settings
# on the path), and openpyxl only reads cell values (no formulas, macros or links are evaluated).
import datetime
import json
import os
import site
import sys

try:
    import openpyxl
except ImportError:  # -I leaves out the user's own site-packages, where openpyxl is installed on this Mac
    sys.path.append(site.getusersitepackages())
    import openpyxl


def cell(v):
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.isoformat()
    if isinstance(v, float) and v.is_integer() and abs(v) < 2**53:
        return int(v)
    return v


def main(folder):
    out = []
    for name in sorted(os.listdir(folder)):
        if not name.lower().endswith('.xlsx') or name.startswith('~$'):
            continue
        wb = openpyxl.load_workbook(os.path.join(folder, name), read_only=True, data_only=True, keep_links=False)
        try:
            for ws in wb.worksheets:
                it = ws.iter_rows(values_only=True)
                title = next(it, ())
                header = list(next(it, ()))
                rows = [[cell(v) for v in r] for r in it if any(v is not None and v != '' for v in r)]
                out.append({'file': name, 'sheet': ws.title, 'title': title[0] if title else None,
                            'header': [h if h is None else str(h).strip() for h in header], 'rows': rows})
        finally:
            wb.close()
    json.dump({'files': out}, sys.stdout, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main(sys.argv[1])
