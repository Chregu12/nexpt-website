#!/usr/bin/env python3
"""Build the German Nexpt field guide from the Angular content and image files.

Install with python3 -m pip install reportlab==5.1.3 Pillow==13.0.0 svglib==2.5.0.
Run with python3 scripts/build-uomf-playbook.py.
"""

import json
from datetime import date
from io import BytesIO
from pathlib import Path
from tempfile import NamedTemporaryFile
from xml.sax.saxutils import escape

from lxml import etree
from PIL import Image, ImageOps
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (
    BaseDocTemplate, Frame, Image as PDFImage, KeepTogether, PageBreak,
    PageTemplate, Paragraph, Spacer, Table, TableStyle,
)
from svglib.svglib import svg2rlg

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "angular/src/app/content/playbook.json"
ASSETS = ROOT / "angular/public/playbook"
DIAGRAMS = ROOT / "UOMF/grafiken"
OUTPUT = ASSETS / "uomf-playbook.pdf"
SOURCES = (
    ("HERMES – Phasen im Projektmanagement", "https://www.hermes.admin.ch/de/projektmanagement/phasen.html"),
    ("Der Scrum Guide (Englisch)", "https://scrumguides.org/scrum-guide.html"),
    ("IBM Think: Software Development Lifecycle", "https://www.ibm.com/de-de/think/topics/sdlc"),
    ("Anthropic: The AI-native SDLC playbook (Original-PDF, englisch)",
     "https://assets.claude.com/5f640b0ae71b855ddd9989d43952da707f62866f.pdf"),
    ("Unified Operating Model Framework (UOMF) -- Platform-Oriented Revision", None),
)

INK = HexColor("#252b28")
GREEN = HexColor("#3c602b")
LIME = HexColor("#d4f68b")
PALE = HexColor("#f1f5ed")
LINE = HexColor("#c4cec0")
MUTED = HexColor("#53624c")
PAGE_W, PAGE_H = A4
MARGIN = 51
WIDTH = PAGE_W - 2 * MARGIN
PHASE_COLORS = ("#e1ecd9", "#dfeaf5", "#eae3f5", "#f7e7d5", "#f4e0e6", "#daeeea")

STYLES = {
    "kicker": ParagraphStyle("kicker", fontName="Helvetica-Bold", fontSize=9,
                             leading=12, textColor=GREEN, spaceAfter=9),
    "cover": ParagraphStyle("cover", fontName="Helvetica-Bold", fontSize=45,
                            leading=47, textColor=INK, spaceAfter=21),
    "title": ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=34,
                            leading=36, textColor=INK, spaceAfter=14),
    "lead": ParagraphStyle("lead", fontName="Helvetica", fontSize=14,
                           leading=20, textColor=MUTED, spaceAfter=18),
    "chapter_title": ParagraphStyle("chapter_title", fontName="Helvetica-Bold", fontSize=29,
                                    leading=32, textColor=INK, spaceAfter=8),
    "chapter_lead": ParagraphStyle("chapter_lead", fontName="Helvetica", fontSize=12,
                                   leading=16, textColor=MUTED, spaceAfter=12),
    "label": ParagraphStyle("label", fontName="Helvetica-Bold", fontSize=11,
                            leading=14, textColor=GREEN, spaceAfter=4,
                            keepWithNext=True),
    "body": ParagraphStyle("body", fontName="Helvetica", fontSize=11.5,
                           leading=16.5, textColor=INK, spaceAfter=13),
    "chapter_body": ParagraphStyle("chapter_body", fontName="Helvetica", fontSize=11,
                                   leading=15, textColor=INK, spaceAfter=8),
    "question": ParagraphStyle("question", fontName="Helvetica", fontSize=11.5,
                               leading=16.5, textColor=INK),
    "source": ParagraphStyle("source", fontName="Helvetica", fontSize=9,
                             leading=13, textColor=GREEN, spaceAfter=4),
    "phase": ParagraphStyle("phase", fontName="Helvetica-Bold", fontSize=12,
                            leading=15, textColor=INK),
    "comparison": ParagraphStyle("comparison", fontName="Helvetica", fontSize=10.5,
                                 leading=14, textColor=INK),
}


def paragraph(text, style="body"):
    return Paragraph(escape(text).replace("\n", "<br/>"), STYLES[style])


def cover_photo():
    with Image.open(ASSETS / "titel.webp") as image:
        rgb = ImageOps.exif_transpose(image).convert("RGB")
        rgb.thumbnail((1600, 1600))
        stream = BytesIO()
        rgb.save(stream, format="JPEG", quality=92, optimize=True)
    stream.seek(0)
    scale = min(WIDTH / rgb.width, 285 / rgb.height)
    return PDFImage(stream, width=rgb.width * scale, height=rgb.height * scale)


def page_chrome(canvas, doc):
    canvas.setFillColor(white)
    canvas.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    canvas.setFillColor(INK)
    canvas.setFont("Helvetica-Bold", 16)
    canvas.drawString(MARGIN, PAGE_H - 45, "Nexpt")
    canvas.setFillColor(LIME)
    canvas.rect(MARGIN + 46, PAGE_H - 45, 6, 6, fill=1, stroke=0)
    canvas.setFont("Helvetica-Bold", 9)
    canvas.setFillColor(GREEN)
    canvas.drawRightString(PAGE_W - MARGIN, PAGE_H - 43, "UOMF  /  PRAXISLEITFADEN")
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.5)
    canvas.line(MARGIN, PAGE_H - 57, PAGE_W - MARGIN, PAGE_H - 57)
    canvas.line(MARGIN, 49, PAGE_W - MARGIN, 49)
    canvas.setFont("Helvetica", 9)
    canvas.setFillColor(MUTED)
    canvas.drawString(MARGIN, 33, "Nexpt  /  Projekt und Betrieb")
    canvas.drawRightString(PAGE_W - MARGIN, 33, f"{doc.page:02d}")


def section(label, value):
    return [paragraph(label, "label"), paragraph(value, "chapter_body")]


def phase_banner(index, name):
    banner = Table(
        [[paragraph(f"{index:02d}", "phase"), paragraph(name, "phase")]],
        colWidths=[42, WIDTH - 42],
    )
    banner.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), HexColor(PHASE_COLORS[index - 1])),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    return banner


def comparison(stage):
    rows = [
        [("Traditionell", "traditional"), ("Mit KI", "ai")],
        [("Artefakt", "artifact"), ("Verantwortung", "owner")],
    ]
    table = Table([
        [[paragraph(label, "label"), paragraph(stage[key], "comparison")]
         for label, key in row]
        for row in rows
    ], colWidths=[WIDTH / 2] * 2)
    table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (-1, -1), PALE),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    return table


def diagram(name):
    path = DIAGRAMS / name
    svg = etree.parse(str(path), etree.XMLParser(resolve_entities=False))
    # The SVG styles and focus overlays serve the interactive web diagrams.
    for element in svg.xpath(
        '//*[local-name()="style" or contains(concat(" ", normalize-space(@class), " "), " fokus ")]'
    ):
        element.getparent().remove(element)
    drawing = svg2rlg(BytesIO(etree.tostring(svg)))
    if not drawing or drawing.width <= 0 or drawing.height <= 0:
        raise ValueError(f"Invalid SVG diagram: {path}")
    scale = min(WIDTH / drawing.width, (PAGE_H - 230) / drawing.height)
    drawing.scale(scale, scale)
    drawing.width *= scale
    drawing.height *= scale
    drawing.hAlign = "CENTER"
    return drawing


def profile_comparison(execution):
    rows = [[paragraph(text, "label") for text in
             ("Arbeitskarte", execution["software"], execution["trust"])]]
    for row in execution["rows"]:
        rows.append([paragraph(row[key], "comparison") for key in ("label", "software", "trust")])
    table = Table(rows, colWidths=[WIDTH * 0.22, WIDTH * 0.39, WIDTH * 0.39], repeatRows=1)
    table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (-1, 0), PALE),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    return table


def build():
    content = json.loads(CONTENT.read_text(encoding="utf-8"))
    article = content["article"]
    captions = content["captions"]
    modes = content["workModes"]
    execution = content["execution"]
    title = article["title"]
    published = date.fromisoformat(article["date"])
    chapters = content["chapters"]
    stages = content["stages"]
    if len(chapters) != len(stages) or len(stages) != len(PHASE_COLORS):
        raise ValueError("Expected six chapters and six stages in matching order")
    story = [
        Spacer(1, 14),
        paragraph(f'{article["category"]} · {article["product"]}', "kicker"),
        paragraph(title.replace(" – ", " –\n"), "cover"),
        paragraph(article["description"], "lead"),
        paragraph(f'{article["author"]} · {published:%d.%m.%Y}' +
                  (f' · Aktualisiert {date.fromisoformat(article["modified"]):%d.%m.%Y}'
                   if article.get("modified") else ''), "source"),
        Spacer(1, 10),
        cover_photo(),
    ]

    story.append(Spacer(1, 22))
    references = [paragraph("Quellen", "label")]
    for label, url in SOURCES:
        if url:
            references.append(Paragraph(
                f'<link href="{escape(url)}"><u>{escape(label)}</u></link>',
                STYLES["source"],
            ))
        else:
            references.append(paragraph(label, "source"))
    story.append(KeepTogether(references))
    story.extend([
        PageBreak(),
        paragraph(content["openingTitle"], "title"),
        paragraph("Das Unified Operating Model Framework (UOMF) " + content["modelText"]),
        diagram("architektur.svg"),
        Spacer(1, 10),
        paragraph(captions["architektur"], "source"),
        paragraph("Abbildung 1 · Business Case NEXPT, Version 4.0.", "source"),
        PageBreak(),
        paragraph(modes["title"], "title"),
        *section(content["methodTitle"], content["intro"]),
        *section("Projektarbeit", modes["project"]),
        *section("Laufender Betrieb", modes["operations"]),
        paragraph(modes["handover"]),
        diagram("kreislauf.svg"),
        Spacer(1, 6),
        paragraph(captions["kreislauf"], "source"),
        PageBreak(),
        paragraph(execution["title"], "chapter_title"),
        paragraph(execution["intro"], "chapter_body"),
        paragraph(execution["patternTitle"], "label"),
        paragraph(execution["pattern"], "chapter_lead"),
        paragraph(execution["example"], "chapter_body"),
        *section(execution["controlTitle"], execution["control"]),
        *section(execution["profileTitle"], execution["profileIntro"]),
        profile_comparison(execution),
        Spacer(1, 10),
        paragraph(execution["source"], "source"),
    ])

    for index, (chapter, stage) in enumerate(zip(chapters, stages), 1):
        story.extend([
            PageBreak(),
            phase_banner(index, stage["name"]),
            Spacer(1, 10),
            paragraph(chapter["title"], "chapter_title"),
            paragraph(chapter["lead"], "chapter_lead"),
            KeepTogether([comparison(stage), Spacer(1, 12)]),
        ])
        for label, key in (("Im Projekt", "project"), ("Im Betrieb", "operations"),
                           ("KI-Prompt", "prompt"), ("Menschlicher Entscheid", "decision"),
                           ("Im Auftrag festhalten", "record")):
            if key == "prompt":
                prompt = Table([[section(label, chapter[key])]], colWidths=[WIDTH])
                prompt.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), PALE),
                    ("LINEBEFORE", (0, 0), (0, 0), 3, GREEN),
                    ("LEFTPADDING", (0, 0), (-1, -1), 14),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                    ("TOPPADDING", (0, 0), (-1, -1), 10),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ]))
                story.extend([prompt, Spacer(1, 14)])
            else:
                story.extend(section(label, chapter[key]))

    example = content["example"]
    pilot = content["pilot"]
    story.extend([
        PageBreak(),
        paragraph(example["title"], "title"),
        paragraph(example["context"], "lead"),
        diagram("entscheid.svg"),
        Spacer(1, 6),
        paragraph(captions["entscheid"], "source"),
        Spacer(1, 18),
        *section("Eintrag nach der Klärung", example["entry"]),
        PageBreak(),
        paragraph("FHNW-PILOT", "kicker"),
        paragraph(pilot["title"], "title"),
        *section("Beobachtung", pilot["observation"]),
        *section("Entscheid", pilot["decision"]),
        Spacer(1, 5),
        diagram("fachsprache.svg"),
        Spacer(1, 6),
        paragraph(captions["fachsprache"], "source"),
        Spacer(1, 12),
        *section("Anwendung", pilot["application"]),
        PageBreak(),
        paragraph("ZUM AUSFÜLLEN", "kicker"),
        paragraph("Arbeitsblatt fürs Team", "title"),
        paragraph(content["worksheetIntro"]),
        Spacer(1, 12),
    ])
    for row in content["worksheet"]:
        lines = Table([[""], [""]], colWidths=[WIDTH], rowHeights=[21, 21])
        lines.setStyle(TableStyle([("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE)]))
        story.append(KeepTogether([
            paragraph(row["label"], "label"),
            paragraph(row["question"], "question"),
            lines, Spacer(1, 12),
        ]))

    with NamedTemporaryFile(dir=ASSETS, suffix=".pdf", delete=False) as temporary:
        target = Path(temporary.name)
    try:
        doc = BaseDocTemplate(str(target), pagesize=A4, title=title, author=article["author"],
                              subject=article["description"],
                              creator="Nexpt Playbook Generator", keywords=article["tags"],
                              lang="de-CH", invariant=True, pageCompression=True)
        frame = Frame(MARGIN, 65, WIDTH, PAGE_H - 143, leftPadding=0,
                      rightPadding=0, topPadding=0, bottomPadding=0)
        def draw_page(canvas, doc):
            if doc.page == 1:
                canvas.setDateFormatter(lambda *_: f"D:{date.fromisoformat(article.get('modified', article['date'])):%Y%m%d}")
            page_chrome(canvas, doc)

        doc.addPageTemplates(PageTemplate(id="guide", frames=[frame], onPage=draw_page))
        doc.build(story)
        target.chmod(0o644)
        target.replace(OUTPUT)
    finally:
        target.unlink(missing_ok=True)


if __name__ == "__main__":
    build()
