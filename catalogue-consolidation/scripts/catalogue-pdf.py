# Catalogue Consolidation: swatches from a maker's own e-catalogue PDF (PD, 28 Nov 2026: Merino's Play e-catalogue, which PD
# downloaded, to cover the laminates Merino's website does not let us fetch).
#   python3 scripts/catalogue-pdf.py <catalogue.pdf> --maker merino [--title "Play e-catalogue 2025"]
# Every swatch in the catalogue sits above a label (a QR code, then "<code> <finish>" and the shade's name). For each label
# this crops a fixed window just above its QR code, inside the smallest tile the catalogue uses, so the crop is the swatch
# itself (no frame, header or name). Writes .data/maker-catalogues/<maker>/: a copy of the PDF, crops/<page>_<code>_<finish>.png
# at 150 dpi, and index.json (page, code, finish, name, crop, average colour). scripts/maker-pictures.mjs --catalogue <maker>
# then matches them to Nucleus laminates. Needs PyMuPDF (fitz). Reads the PDF only; nothing leaves this Mac.
import sys, os, re, json, shutil, argparse, collections, datetime
import fitz

ap = argparse.ArgumentParser()
ap.add_argument('pdf'); ap.add_argument('--maker', required=True); ap.add_argument('--title', default='')
a = ap.parse_args()
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, '.data', 'maker-catalogues', a.maker)
os.makedirs(os.path.join(out, 'crops'), exist_ok=True)
pdf = os.path.join(out, 'catalogue.pdf')
if os.path.abspath(a.pdf) != pdf: shutil.copyfile(a.pdf, pdf)

d = fitz.open(pdf)
CODE = re.compile(r'^\s*([0-9][0-9A-Z]{3,5})\s+([A-Z][A-Z0-9+&/ ]{0,8}?)\s*$')
labels = []
for pi, p in enumerate(d):
    lines = []
    for b in p.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            t = ''.join(s['text'] for s in l['spans']).strip()
            if t: lines.append((t, l['bbox']))
    qrs = [fitz.Rect(i['bbox']) for i in p.get_image_info() if 24 <= i['bbox'][2] - i['bbox'][0] <= 34 and 24 <= i['bbox'][3] - i['bbox'][1] <= 34]
    for t, bb in lines:
        m = CODE.match(t)
        if not m: continue
        x0, y0 = bb[0], bb[1]
        q = [r for r in qrs if -2 <= x0 - r.x1 <= 14 and abs(r.y0 - y0) <= 14]
        if not q: continue  # a code without its QR code is an index line, not a swatch
        r = q[0]
        name = ' '.join(t2 for t2, b2 in lines if 0 < b2[1] - y0 < 30 and abs(b2[0] - x0) < 6).strip()
        finish = re.sub(r'\s+', ' ', m.group(2)).strip()
        clip = fitz.Rect(r.x0 + 6, r.y0 - 85, r.x0 + 100, r.y0 - 16)
        fn = f"p{pi + 1}_{m.group(1)}_{re.sub(r'[^A-Za-z0-9]+', '', finish.replace('+', 'P'))}.png"
        p.get_pixmap(clip=clip, dpi=150).save(os.path.join(out, 'crops', fn))
        px = p.get_pixmap(clip=clip, dpi=10); s = px.samples; n = len(s) // px.n
        hexc = '#%02x%02x%02x' % tuple(int(sum(s[i::px.n]) / n) for i in range(3))
        labels.append({'page': pi + 1, 'code': m.group(1), 'finish': finish, 'name': re.sub(r'\s+', ' ', name), 'crop': f'crops/{fn}', 'hex': hexc})

json.dump({'maker': a.maker, 'title': a.title, 'pages': d.page_count, 'made': datetime.datetime.now().isoformat(timespec='seconds'), 'labels': labels}, open(os.path.join(out, 'index.json'), 'w'), indent=1)
print(f"{a.maker} catalogue: {d.page_count} pages, {len(labels)} swatches, {len({l['code'] for l in labels})} codes -> .data/maker-catalogues/{a.maker}/")
