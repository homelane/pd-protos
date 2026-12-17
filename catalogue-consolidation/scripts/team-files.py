# Project Atom: the three files the category and data teams shared on 30 Nov and 1 Dec 2026, read once into JSON (read-only;
# PD, 1 Dec 2026: "plug all four in the most relevant place"). Run with python3 -I (the files are untrusted downloads):
#   npm run team-files        (looks for the files in CC_INPUTS, default ../Catalogue Consolidation Inputs)
# Writes into .data/workbooks/, beside the category workbooks:
#   dcsku.json     DesignCafe SKU Insights, HO projects, by RM code: category, sub-category, code, description, unit, and
#                  for each month its cost, quantity, customers, unit cost, unit cost a Nucleus unit; each month's revenue
#                  and customers (the header rows). Costs are what DesignCafe issued to the homes it handed over that month.
#   dcstock.json   DesignCafe's JIT and MSL tagging: each material at each location, its tag, stock health, category, vendor
#   hlorders.json  HomeLane's materials by order size: unique customers by dispatch month and order bucket (0-4L to 16L+)
# Codes, amounts and counts only; no customer is named in any of the three.
import csv, datetime, json, os, re, site, sys
try:
    import openpyxl
except ImportError:  # python3 -I leaves out the user's site-packages, where openpyxl is installed
    sys.path.append(site.getusersitepackages())
    import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('CC_INPUTS', os.path.join(ROOT, '..', 'Catalogue Consolidation Inputs'))
OUT = os.path.join(ROOT, '.data', 'workbooks')
FILES = {
    'dcsku': 'DesignCafe SKU Insights - HO Projects - RM Codes.csv',
    'dcstock': 'DC JIT MSL Tagging.xlsx',
    'hlorders': 'SKU wise Monthly Bucket - Summary.csv',
}
CODE = re.compile(r'^RM\d+$')


def num(x):
    s = str(x if x is not None else '').replace(',', '').replace('%', '').strip()
    if s in ('', '-', '#N/A', '#DIV/0!', '#REF!', 'err'):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def rows_of(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        return list(csv.reader(f))


def dcsku(path):
    rows = rows_of(path)
    hdr = rows[3]
    months = [(h.split('_')[0], i) for i, h in enumerate(hdr) if h.endswith('_Cost$')]
    head = [{'m': m, 'revenue': num(rows[0][i + 1]) if len(rows[0]) > i + 1 else None, 'customers': num(rows[1][i + 1]) if len(rows[1]) > i + 1 else None} for m, i in months]
    out = []
    for r in rows[4:]:
        if len(r) < 6 or not (r[0].strip() or r[2].strip()):
            continue
        by = {}
        for m, i in months:
            v = [num(r[i + k]) if len(r) > i + k else None for k in range(5)]  # cost, qty, customers, unit, unit a Nucleus unit
            if any(x is not None for x in v):
                by[m] = v
        code = r[2].strip()
        out.append({'cat': r[0].strip(), 'sub': r[1].strip(), 'code': code if CODE.match(code) else None, 'desc': r[3].strip(), 'uom': r[4].strip(), 'spU': num(r[5]), 'm': by})
    return {'months': head, 'rows': out}


def dcstock(path):
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    hdr = [str(h or '').strip() for h in next(it)]
    want = {'Material': 'code', 'Material Description': 'desc', 'Location': 'loc', 'Current Status': 'status', 'Category': 'cat', 'Vendor': 'vendor', 'Matching SKU': 'match', 'JIT/MSL': 'tag'}
    ix = {want[h]: i for i, h in enumerate(hdr) if h in want}
    missing = [v for v in want.values() if v not in ix]
    if missing:
        raise SystemExit(f'dcstock: no column for {missing} in {hdr}')
    out = []
    for r in it:
        if not r or ix['code'] >= len(r) or r[ix['code']] is None:
            continue
        g = lambda k: (str(r[ix[k]]).strip() if ix[k] < len(r) and r[ix[k]] is not None else '')
        code = g('code')
        if not CODE.match(code):
            continue
        out.append({k: g(k) for k in ix})
    return {'columns': hdr, 'rows': out}


def hlorders(path):
    rows = rows_of(path)
    months, buckets = rows[1], rows[2]
    cols, m = [], ''
    for j in range(1, len(buckets)):
        if j < len(months) and months[j].strip():
            m = months[j].strip()
        if buckets[j].strip():
            cols.append((j, m, buckets[j].strip()))
    out = []
    for r in rows[3:]:
        code = (r[0] if r else '').strip()
        if not CODE.match(code):
            continue
        by = {}
        for j, mm, b in cols:
            v = num(r[j]) if j < len(r) else None
            if v:
                by.setdefault(mm, {})[b] = int(v)
        out.append({'code': code, 'm': by})
    return {'buckets': sorted({b for _, _, b in cols}, key=lambda b: float(re.match(r'\d+', b).group())), 'months': sorted({mm for _, mm, _ in cols}, key=lambda s: (s[3:], s[:2])), 'rows': out}


def main():
    os.makedirs(OUT, exist_ok=True)
    for key, name in FILES.items():
        f = os.path.join(SRC, name)
        if not os.path.exists(f):
            print(f'missing: {name}', file=sys.stderr)
            continue
        data = {'dcsku': dcsku, 'dcstock': dcstock, 'hlorders': hlorders}[key](f)
        data.update({'key': key, 'file': name, 'read': datetime.datetime.now().isoformat(timespec='seconds')})
        with open(os.path.join(OUT, f'{key}.json'), 'w') as o:
            json.dump(data, o, ensure_ascii=False)
        print(f"{key}: {len(data['rows'])} rows")


if __name__ == '__main__':
    main()
