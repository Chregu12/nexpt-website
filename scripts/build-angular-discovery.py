#!/usr/bin/env python3
"""Export discovery and search from the HTML that the Angular release actually serves."""
import json
import re
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / 'angular/dist/nexpt-angular/browser'
SEO = json.loads((ROOT / 'angular/src/app/content/seo.json').read_text())
ORIGIN = 'https://nexpt.ch'
CONTENT_DATE = '2026-12-08'
SKIP = {'svg', 'script', 'style', 'form', 'button', 'noscript', 'app-playbook-gallery'}
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}
SECTIONS = {
    'work': ['nexpt-workflow'],
    'funktionen': ['work-modes', 'work-hierarchy', 'agentic-ai', 'work-onboarding'],
    'hr': ['hr-portale', 'hr-bereiche'],
    'outline': ['outline-views', 'outline-onboarding'],
    'integration': ['end-to-end', 'identitaet', 'eintritt', 'wechsel', 'austritt'],
    'einsatzbereiche': ['marketing', 'produktentwicklung', 'service', 'personalprozesse', 'teamwissen'],
    'faq': ['faq-idea', 'faq-together', 'faq-products', 'faq-next', 'faq-agentic-ai', 'faq-konditionen'],
    'wer-wir-sind': ['film-title'],
    'arbeitsweise': ['architektur', 'arbeitsmodi', 'ausfuehrung', 'auftrag-klaeren', 'ablauf-entwerfen', 'vorlage-erstellen', 'checkliste-erproben', 'betrieb-uebernehmen', 'wirkung-nachpruefen', 'beispieleintrag', 'praxisbericht', 'arbeitsblatt'],
    'entwicklung': ['entwicklung-phasen', 'entwicklung-beispiel', 'entwicklung-auftrag', 'entwicklung-entwurf', 'entwicklung-umsetzung', 'entwicklung-abnahme', 'entwicklung-release', 'entwicklung-betrieb'],
}
# An interactive recommendation is not prerendered until a measurement is selected.
# Its source values are rendered as ordinary example documentation as well.

class Node:
    def __init__(self, tag='', attrs=()):
        self.tag, self.attrs, self.children = tag, dict(attrs), []

    def walk(self):
        yield self
        for child in self.children:
            if isinstance(child, Node):
                yield from child.walk()


class Document(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.root = Node()
        self.stack = [self.root]
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs)
        self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.stack.pop()

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def plain(node):
    if isinstance(node, str):
        return node
    if node.tag in SKIP or node.attrs.get('aria-hidden') == 'true':
        return ''
    return ' '.join(plain(child) for child in node.children)


def compact(text):
    return re.sub(r'\s+', ' ', text).strip()


def markdown(node):
    if isinstance(node, str):
        return node
    if node.tag in SKIP or node.attrs.get('aria-hidden') == 'true':
        return ''
    if node.tag == 'tr':
        return '\n' + ' | '.join(compact(plain(n)) for n in node.children if isinstance(n, Node) and n.tag in {'th', 'td'}) + '\n'
    body = ''.join(markdown(child) for child in node.children)
    if node.tag in {'h1', 'h2', 'h3', 'h4', 'summary'}:
        level = int(node.tag[1]) if node.tag.startswith('h') else 3
        return '\n\n' + '#' * level + ' ' + compact(body) + '\n\n'
    if node.tag == 'a' and node.attrs.get('href'):
        return '[' + compact(body) + '](' + urljoin(ORIGIN, node.attrs['href']) + ')'
    if node.tag in {'p', 'li', 'dt', 'dd', 'div', 'section', 'blockquote', 'figure'}:
        return '\n' + body.strip() + '\n'
    if node.tag == 'br':
        return ' '
    return body


def export():
    pages, chunks, search = [], [], []
    for slug, meta in SEO.items():
        path = meta['canonical'].removeprefix(ORIGIN)
        source = (BUILD / path.strip('/') / 'index.html').read_text()
        doc = Document(source)
        nodes = list(doc.root.walk())
        if any(n.tag == 'meta' and n.attrs.get('name') == 'robots' and 'noindex' in n.attrs.get('content', '') for n in nodes):
            continue
        main = next(n for n in nodes if n.tag == 'main')
        title = compact(plain(next(n for n in main.walk() if n.tag == 'h1')))
        body = re.sub(r'\n[ \t]+', '\n', markdown(main))
        body = re.sub(r'\n{3,}', '\n\n', body).strip()
        pages.append({'slug': slug, 'url': meta['canonical'], 'title': title, 'text': body})
        product = {'hr': 'Nexpt HR', 'outline': 'Nexpt Outline', 'integration': 'Nexpt Suite', 'einsatzbereiche': 'Nexpt Suite'}.get(slug, 'Nexpt Work')
        lead = next((compact(plain(n)) for n in main.walk() if n.tag == 'p' and plain(n).strip()), title)
        search.append({'url': path, 'title': {'work': 'Nexpt Work', 'hr': 'Nexpt HR', 'outline': 'Nexpt Outline', 'integration': 'Nexpt Suite und Integration'}.get(slug, title), 'text': compact(plain(main))})
        # A page-level source covers definitions and introductions without an anchor.
        chunks.append({'title': title, 'product': product, 'canonical_url': meta['canonical'], 'source_url': meta['canonical'], 'requires_configuration': bool(re.search(r'eingerichtet|konfiguriert|Anbindung', lead, re.I)), 'fictional': False, 'text': lead})
        for section in SECTIONS.get(slug, []):
            node = next((n for n in main.walk() if n.attrs.get('id') == section), None)
            if node is None:
                raise ValueError(f'Missing source section: {path}#{section}')
            heading = next((n for n in node.walk() if n.tag in {'h2', 'h3', 'h4', 'summary'}), None)
            section_title = compact(plain(heading)) if heading else title
            text = compact(plain(node))
            if section == 'identitaet':
                section_title = 'OpenDirectory, Microsoft Entra ID und Nexpt Single Sign-On'
            if section == 'hr-portale':
                section_title = 'Nexpt HR · HR-Portal und Mitarbeitenden-Self-Service'
            if section == 'ausfuehrung':
                section_title = 'UOMF · Arbeitsmuster und Operating Profile'
            if section in {'eintritt', 'wechsel', 'austritt'}:
                section_title = {'eintritt': 'Eintritt, Joiner und Onboarding', 'wechsel': 'Wechsel und Mover', 'austritt': 'Austritt und Leaver'}[section]
            url = meta['canonical'] + '#' + section
            chunks.append({'title': section_title, 'product': product, 'canonical_url': meta['canonical'], 'source_url': url, 'requires_configuration': bool(re.search(r'eingerichtet|konfiguriert|Anbindung', text, re.I)), 'fictional': (slug == 'entwicklung' and section != 'entwicklung-phasen') or section in {'beispieleintrag', 'nexpt-workflow'} or bool(re.search(r'fiktiv|Beispieldaten', text, re.I)), 'text': text})
            search.append({'url': path + '#' + section, 'title': section_title, 'text': text})
    assert len(pages) == 11, f'Expected eleven index pages, got {len(pages)}'
    (BUILD / 'search-index.json').write_text(json.dumps(search, ensure_ascii=False, indent=2) + '\n')
    (BUILD / 'knowledge-base.json').write_text(json.dumps(chunks, ensure_ascii=False, indent=2) + '\n')
    # The checked-in index mirrors the public artifact for editorial inspection.
    (ROOT / 'angular/src/app/content/search-index.json').write_text(json.dumps(search, ensure_ascii=False, indent=2) + '\n')
    full = '\n\n'.join('# ' + p['title'] + '\n\nQuelle: ' + p['url'] + '\n\n' + p['text'] for p in pages) + '\n'
    (BUILD / 'llms-full.txt').write_text(full)
    (BUILD / 'llms.txt').write_text((ROOT / 'angular/public/llms.txt').read_text())
    sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    sitemap += ''.join('  <url><loc>' + escape(p['url']) + '</loc><lastmod>' + CONTENT_DATE + '</lastmod></url>\n' for p in pages)
    (BUILD / 'sitemap-pages.xml').write_text(sitemap + '</urlset>\n')
    index = '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    index += ''.join('  <sitemap><loc>' + ORIGIN + '/sitemap-' + kind + '.xml</loc></sitemap>\n'
                     for kind in ['pages', 'posts', 'authors', 'tags'])
    (BUILD / 'sitemap.xml').write_text(index + '</sitemapindex>\n')
    print(f'Discovery: {len(pages)} pages, {len(chunks)} source blocks, {len(search)} search entries')


if __name__ == '__main__':
    export()
