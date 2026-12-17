# Catalogue Consolidation: the pictures inside HomeLane's own workbooks (PD, 29 Nov 2026: "fill the pictures where
# possible"). HomeLane's handle offering and accessory decks carry a picture beside each row; Excel keeps those as
# drawings anchored to a cell, which openpyxl does not read when a sheet was saved from Google Sheets. This reads the
# anchors straight from the workbook's XML, copies each picture out, and writes every visible sheet's rows beside them.
#   python3 scripts/workbook-pictures.py <workbook.xlsx> <out dir>
# Writes <out dir>/index.json: { sheets: [{ name, rows: { "<row>": [cell values] }, images: [{ row, col, file }] }] }
# (rows and columns from 1). Read-only on the workbook.
import json, os, posixpath, sys, zipfile, hashlib
import xml.etree.ElementTree as ET
import openpyxl

NS = {
    'm': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'rel': 'http://schemas.openxmlformats.org/package/2006/relationships',
    'xdr': 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
}
RID = '{%s}id' % NS['r']
EMBED = '{%s}embed' % NS['r']


def rels(z, part):
    d, b = posixpath.split(part)
    p = posixpath.join(d, '_rels', b + '.rels')
    if p not in z.namelist():
        return {}
    root = ET.fromstring(z.read(p))
    return {x.get('Id'): posixpath.normpath(posixpath.join(d, x.get('Target'))) for x in root.findall('rel:Relationship', NS)}


def main(src, out):
    os.makedirs(out, exist_ok=True)
    z = zipfile.ZipFile(src)
    wbx = ET.fromstring(z.read('xl/workbook.xml'))
    wrels = rels(z, 'xl/workbook.xml')
    values = openpyxl.load_workbook(src, data_only=True, read_only=True)
    sheets = []
    for s in wbx.find('m:sheets', NS):
        name, state, part = s.get('name'), s.get('state', 'visible'), wrels.get(s.get(RID))
        if state != 'visible' or not part:
            continue
        images = []
        root = ET.fromstring(z.read(part))
        srels = rels(z, part)
        for d in root.findall('m:drawing', NS):
            dpart = srels.get(d.get(RID))
            if not dpart:
                continue
            drels = rels(z, dpart)
            droot = ET.fromstring(z.read(dpart))
            for anchor in list(droot):
                frm = anchor.find('xdr:from', NS)
                blip = anchor.find('.//a:blip', NS)
                if frm is None or blip is None:
                    continue
                media = drels.get(blip.get(EMBED))
                if not media or media not in z.namelist():
                    continue
                data = z.read(media)
                ext = posixpath.splitext(media)[1].lower() or '.img'
                fname = hashlib.sha1(data).hexdigest()[:16] + ext
                fp = os.path.join(out, fname)
                if not os.path.exists(fp):
                    with open(fp, 'wb') as f:
                        f.write(data)
                images.append({'row': int(frm.find('xdr:row', NS).text) + 1, 'col': int(frm.find('xdr:col', NS).text) + 1, 'file': fname})
        ws = values[name]
        rows = {}
        for i, row in enumerate(ws.iter_rows(values_only=True), start=1):
            vals = [None if v is None else (v if isinstance(v, (int, float)) else str(v)) for v in row]
            while vals and vals[-1] is None:
                vals.pop()
            if vals:
                rows[str(i)] = vals
        sheets.append({'name': name, 'rows': rows, 'images': images})
    with open(os.path.join(out, 'index.json'), 'w') as f:
        json.dump({'workbook': os.path.basename(src), 'sheets': sheets}, f)
    print(f"{os.path.basename(src)}: " + ', '.join(f"{s['name']} {len(s['rows'])} rows, {len(s['images'])} pictures" for s in sheets))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
