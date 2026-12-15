# Catalogue Consolidation: the seven category workbooks PD shared on 27 Nov 2026, read once into JSON (read-only).
#   npm run workbooks            (python3 with openpyxl; the files are looked for in CC_WORKBOOKS, default ~/Downloads)
# Writes .data/workbooks/<key>.json: every sheet as rows of cell values, so the build reads each table by its header.
# The register of what each sheet holds is Protos/docs/catalogue-transformation/workbooks.json.
import json, os, sys, datetime
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = os.path.join(ROOT, '..', 'docs', 'catalogue-transformation', 'workbooks.json')
SRC = os.environ.get('CC_WORKBOOKS', os.path.expanduser('~/Downloads'))
OUT = os.path.join(ROOT, '.data', 'workbooks')


def val(v):
    if v is None:
        return None
    if isinstance(v, (int, float, str, bool)):
        return v
    if isinstance(v, (datetime.date, datetime.datetime)):
        return v.isoformat()
    return str(v)


def main():
    reg = json.load(open(REG))
    os.makedirs(OUT, exist_ok=True)
    for wb in reg['workbooks']:
        f = os.path.join(SRC, wb['file'])
        if not os.path.exists(f):
            print(f"missing: {wb['file']}", file=sys.stderr)
            continue
        book = openpyxl.load_workbook(f, read_only=True, data_only=True)
        sheets = {}
        for ws in book.worksheets:
            rows = []
            for row in ws.iter_rows(values_only=True):
                r = [val(v) for v in row]
                while r and r[-1] in (None, ''):
                    r.pop()
                rows.append(r)
            while rows and not rows[-1]:
                rows.pop()
            sheets[ws.title] = rows
        out = {'key': wb['key'], 'file': wb['file'], 'read': datetime.datetime.now().isoformat(timespec='seconds'), 'sheets': sheets}
        json.dump(out, open(os.path.join(OUT, f"{wb['key']}.json"), 'w'), ensure_ascii=False)
        print(f"{wb['key']}: {len(sheets)} sheets")


if __name__ == '__main__':
    main()
