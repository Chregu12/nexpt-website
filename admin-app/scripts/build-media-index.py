#!/usr/bin/env python3
"""Erzeugt media-index.json: alle Bilder von nexpt.ch mit Angabe, wo sie verwendet werden.

Nur Python 3 Standardbibliothek. Aufruf (Server, als root):
  python3 build-media-index.py --angular /var/www/nexpt-angular/current \
      --ghost-content /opt/ghost/content --out /var/www/nexpt-admin/data/media-index.json
Lokal:
  python3 build-media-index.py --angular ../angular/dist/nexpt-angular/browser --theme ../themes/nexpt-blog/assets --out /tmp/media-index.json
Beitraege und Seiten aus Ghost ergaenzt die Admin-App live ueber die API.
"""
import argparse, json, os, re, struct, sys
from datetime import datetime, timezone
from urllib.parse import unquote

MEDIA_EXT = {'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'ico', 'mp4', 'webm'}
TEXT_EXT = {'html', 'css', 'js', 'json', 'webmanifest', 'xml'}
EXT_RE = '|'.join(sorted(MEDIA_EXT))
REF_RE = re.compile(r'''[^\s"'()<>,=\\]*?\.(?:%s)(?![A-Za-z0-9_])''' % EXT_RE, re.I)
SKIP_DIRS = {'size', 'format', 'node_modules', '.git'}
SITE_HOSTS = re.compile(r'^https?://(?:www\.)?nexpt\.ch', re.I)


def dims(path, ext):
    """Breite und Hoehe per Header-Parsing, sonst (None, None)."""
    try:
        with open(path, 'rb') as f:
            head = f.read(65536 if ext in ('svg', 'jpg', 'jpeg') else 64)
            if ext == 'png' and head[:8] == b'\x89PNG\r\n\x1a\n':
                return struct.unpack('>II', head[16:24])
            if ext == 'gif' and head[:3] == b'GIF':
                return struct.unpack('<HH', head[6:10])
            if ext == 'webp' and head[:4] == b'RIFF' and head[8:12] == b'WEBP':
                kind = head[12:16]
                if kind == b'VP8 ':
                    w, h = struct.unpack('<HH', head[26:30])
                    return w & 0x3FFF, h & 0x3FFF
                if kind == b'VP8L':
                    b = head[21:25]
                    bits = b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24
                    return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
                if kind == b'VP8X':
                    return 1 + int.from_bytes(head[24:27], 'little'), 1 + int.from_bytes(head[27:30], 'little')
            if ext in ('jpg', 'jpeg') and head[:2] == b'\xff\xd8':
                i = 2
                while i + 9 < len(head):
                    if head[i] != 0xFF:
                        i += 1
                        continue
                    m = head[i + 1]
                    if m in (0xD8, 0x01) or 0xD0 <= m <= 0xD7:
                        i += 2
                        continue
                    seg = struct.unpack('>H', head[i + 2:i + 4])[0]
                    if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                        h, w = struct.unpack('>HH', head[i + 5:i + 9])
                        return w, h
                    i += 2 + seg
            if ext == 'svg':
                txt = head.decode('utf-8', 'ignore')
                tag = re.search(r'<svg\b[^>]*>', txt, re.I | re.S)
                if tag:
                    t = tag.group(0)
                    vb = re.search(r'viewBox\s*=\s*["\']\s*[-\d.eE]+[ ,]+[-\d.eE]+[ ,]+([\d.eE]+)[ ,]+([\d.eE]+)', t)
                    if vb:
                        return round(float(vb.group(1))), round(float(vb.group(2)))
                    w = re.search(r'\swidth\s*=\s*["\']([\d.]+)(?:px)?["\']', t)
                    h = re.search(r'\sheight\s*=\s*["\']([\d.]+)(?:px)?["\']', t)
                    if w and h:
                        return round(float(w.group(1))), round(float(h.group(1)))
    except (OSError, struct.error, ValueError):
        pass
    return None, None


def walk_media(root, prefix, source, items, skip_top=()):
    if not root or not os.path.isdir(root):
        return
    for dp, dn, fn in os.walk(root):
        dn[:] = sorted(d for d in dn if d not in SKIP_DIRS and not (dp == root and d in skip_top))
        for name in sorted(fn):
            ext = name.rsplit('.', 1)[-1].lower() if '.' in name else ''
            if ext not in MEDIA_EXT:
                continue
            full = os.path.join(dp, name)
            rel = os.path.relpath(full, root).replace(os.sep, '/')
            url = prefix + rel
            st = os.stat(full)
            w, h = dims(full, ext)
            items[(source, url)] = {'url': url, 'source': source, 'name': name, 'ext': ext, 'bytes': st.st_size,
                          'width': w, 'height': h,
                          'mtime': datetime.fromtimestamp(st.st_mtime, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                          'usedIn': []}


def page_of(rel):
    """home/index.html -> /home, work/hr/index.html -> /work/hr/, index.html -> /"""
    rel = rel.replace(os.sep, '/')
    if rel == 'index.html':
        return '/'
    d = rel[:-len('/index.html')] if rel.endswith('/index.html') else rel
    return '/' + d if d in ('home',) else '/' + d + '/'


def resolve(ref, base_dir, urls):
    """Verweis in eine bekannte Bild-URL aufloesen oder None."""
    r = SITE_HOSTS.sub('', ref.strip())
    if re.match(r'^(?:[a-z]+:)?//', r, re.I) or r.startswith('data:'):
        return None
    r = unquote(re.split(r'[?#]', r)[0])
    r = re.sub(r'/content/images/size/w\d+(?:h\d+)?/(?:format/\w+/)?', '/content/images/', r)
    cands = []
    if r.startswith('/'):
        cands.append(r)
    else:
        r2 = r[2:] if r.startswith('./') else r
        cands += [os.path.normpath(os.path.join(base_dir, r2)).replace(os.sep, '/'), '/' + r2.lstrip('./')]
    for c in cands:
        c = '/' + c.lstrip('/')
        if c in urls:
            return c
        if c.startswith('/assets/') and '/assets/' + c[8:] in urls:
            return '/assets/' + c[8:]
    return None


def add_use(item, kind, label, link, seen):
    key = (id(item), kind, label)
    if key in seen:
        return
    seen.add(key)
    item['usedIn'].append({'kind': kind, 'label': label, 'url': link})


def scan_text(path, rel, urls, seen):
    ext = rel.rsplit('.', 1)[-1].lower()
    try:
        with open(path, 'r', encoding='utf-8', errors='ignore') as f:
            text = f.read()
    except OSError:
        return
    if '.' not in text:
        return
    base_dir = '/' + os.path.dirname(rel).replace(os.sep, '/')
    base_dir = base_dir if base_dir != '/' else '/'
    if ext == 'html':
        page = page_of(rel)
        meta_parts = [m.group(0) for m in re.finditer(r'<(?:meta|link)\b[^>]*>', text, re.I)]
        meta_parts += [m.group(0) for m in re.finditer(r'<script[^>]*ld\+json[^>]*>.*?</script>', text, re.I | re.S)]
        rest = text
        for part in meta_parts:
            rest = rest.replace(part, ' ')
        for part in meta_parts:
            for ref in REF_RE.findall(part):
                u = resolve(ref, '/', urls)
                if u:
                    add_use(urls[u], 'meta', 'Meta-Angaben von ' + page, page, seen)
        for ref in REF_RE.findall(rest):
            u = resolve(ref, '/', urls)
            if u:
                add_use(urls[u], 'seite', 'Seite ' + page, page, seen)
    else:
        label = ('Stylesheet ' if ext == 'css' else 'Skript ' if ext == 'js' else 'Datei ') + '/' + rel.replace(os.sep, '/')
        kind = 'css' if ext in ('css', 'js') else 'meta'
        # CSS: url() ist relativ zur CSS-Datei, bei gebauten Bundles meist zur Wurzel
        for ref in REF_RE.findall(text):
            u = resolve(ref, base_dir if ext == 'css' else '/', urls)
            if u:
                add_use(urls[u], kind, label, '', seen)


def scan_tree(root, urls, seen):
    for dp, dn, fn in os.walk(root):
        dn[:] = sorted(d for d in dn if d not in SKIP_DIRS)
        for name in sorted(fn):
            ext = name.rsplit('.', 1)[-1].lower() if '.' in name else ''
            if ext not in TEXT_EXT or name == 'index.csr.html':
                continue
            if name.endswith(('.md', '.txt')) or name in ('search-index.json', 'knowledge-base.json'):
                continue
            full = os.path.join(dp, name)
            scan_text(full, os.path.relpath(full, root), urls, seen)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--angular', help='Release-Ordner der Marketing-Seiten')
    ap.add_argument('--ghost-content', help='Ghost content-Ordner (images, media, files, themes)')
    ap.add_argument('--theme', help='Assets des Blog-Themes (Standard: <ghost-content>/themes/nexpt-blog/assets)')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    items = {}
    walk_media(a.angular, '/', 'website', items)
    if a.ghost_content:
        for sub in ('images', 'media', 'files'):
            walk_media(os.path.join(a.ghost_content, sub), '/content/%s/' % sub, 'ghost', items)
    theme = a.theme or (os.path.join(a.ghost_content, 'themes', 'nexpt-blog', 'assets') if a.ghost_content else None)
    walk_media(theme, '/assets/', 'theme', items)

    # Website und Ghost teilen sich den URL-Raum, das Blog-Theme hat eigene Verweise (/assets/... im Theme-CSS)
    site_lookup = {it['url']: it for it in items.values() if it['source'] != 'theme'}
    theme_lookup = {it['url']: it for it in items.values() if it['source'] == 'theme'}
    seen = set()
    if a.angular:
        scan_tree(a.angular, site_lookup, seen)
    if theme and os.path.isdir(theme):
        scan_tree(theme, theme_lookup, seen)
    if a.ghost_content:
        theme_root = os.path.join(a.ghost_content, 'themes', 'nexpt-blog')
        if os.path.isdir(theme_root):
            scan_tree(theme_root, theme_lookup, seen)

    lst = sorted(items.values(), key=lambda i: (i['source'], i['url']))
    out = {'generated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'items': lst}
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    tmp = a.out + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    os.replace(tmp, a.out)
    unused = [i for i in lst if not i['usedIn']]
    by = {}
    for i in lst:
        by[i['source']] = by.get(i['source'], 0) + 1
    print('Bilder gesamt: %d (%s)' % (len(lst), ', '.join('%s %d' % kv for kv in sorted(by.items()))))
    print('Ungenutzt: %d' % len(unused))
    print('Ohne Masse: %d' % sum(1 for i in lst if i['width'] is None and i['ext'] not in ('mp4', 'webm')))
    print('Geschrieben: ' + a.out)


if __name__ == '__main__':
    sys.exit(main())
