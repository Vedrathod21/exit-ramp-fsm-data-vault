#!/usr/bin/env python3
"""
EXITRAMP FSM DATA VAULT — Documentation Generator
Cloud Dynasty · Beyond Boundaries. Beyond Time.
"""

from docx import Document
from docx.shared import Inches, Pt, RGBColor, Cm, Twips
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml.ns import qn, nsmap
from docx.oxml import OxmlElement
import os

OUTPUT_DIR = os.path.dirname(os.path.abspath(__file__))
DOCX_PATH = os.path.join(OUTPUT_DIR, "EXITRAMP_FSM_DATA_VAULT_Product_Specification.docx")

# Cloud Dynasty colours
CD_BLACK = RGBColor(0x03, 0x05, 0x09)
CD_GOLD = RGBColor(0xC8, 0xA9, 0x6B)
CD_BLUE = RGBColor(0x31, 0x5D, 0x91)
CD_IVORY = RGBColor(0xF4, 0xF3, 0xEF)
CD_SILVER = RGBColor(0xD9, 0xE0, 0xE8)
CD_PLATINUM = RGBColor(0xAA, 0xB7, 0xC8)
CD_VIOLET = RGBColor(0x65, 0x50, 0xA0)
CD_MUTED = RGBColor(0x92, 0x9C, 0xAB)


def set_run_font(run, name="Calibri", size=11, bold=False, color=None, italic=False):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    if color:
        run.font.color.rgb = color


def add_heading_styled(doc, text, level=1):
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        if level == 1:
            set_run_font(run, "Georgia", 18, bold=True, color=CD_GOLD)
        elif level == 2:
            set_run_font(run, "Georgia", 14, bold=True, color=CD_BLUE)
        else:
            set_run_font(run, "Calibri", 12, bold=True, color=CD_PLATINUM)
    return p


def add_para(doc, text, size=11, bold=False, color=None, italic=False, space_after=8):
    p = doc.add_paragraph()
    run = p.add_run(text)
    set_run_font(run, "Calibri", size, bold=bold, color=color or CD_BLACK, italic=italic)
    p.paragraph_format.space_after = Pt(space_after)
    return p


def add_bullet(doc, text, size=11):
    p = doc.add_paragraph(style="List Bullet")
    run = p.add_run(text)
    set_run_font(run, "Calibri", size, color=CD_BLACK)
    return p


def build():
    doc = Document()

    # Margins
    for section in doc.sections:
        section.top_margin = Cm(2.0)
        section.bottom_margin = Cm(2.0)
        section.left_margin = Cm(2.2)
        section.right_margin = Cm(2.2)

    # ── Cover ──────────────────────────────────────────────────────────────
    for _ in range(3):
        doc.add_paragraph()

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("CLOUD DYNASTY")
    set_run_font(run, "Georgia", 14, bold=True, color=CD_GOLD)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("EXITRAMP FSM DATA VAULT")
    set_run_font(run, "Georgia", 28, bold=True, color=CD_BLACK)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("Vendor-Neutral Continuous Backup &\nOne-Click Migration Packages")
    set_run_font(run, "Calibri", 14, color=CD_BLUE)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("Beyond Boundaries. Beyond Time.")
    set_run_font(run, "Georgia", 12, italic=True, color=CD_VIOLET)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("Product Specification & Technical Delivery  ·  v1.0.0")
    set_run_font(run, "Calibri", 10, color=CD_MUTED)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("December 2026")
    set_run_font(run, "Calibri", 10, color=CD_MUTED)

    doc.add_page_break()

    # ── 1. Executive Summary ───────────────────────────────────────────────
    add_heading_styled(doc, "1. Executive Summary", 1)

    add_para(
        doc,
        "EXITRAMP FSM DATA VAULT is a Cloud Dynasty product that solves the chronic "
        "data lock-in problem in Field Service Management. Ops teams are repeatedly "
        "trapped by incomplete exports and messy migrations — job history, photos, "
        "forms and customer communications remain fragmented across quoting, photo, "
        "invoicing and scheduling tools.",
    )
    add_para(
        doc,
        "EXITRAMP provides continuous, vendor-neutral backup of the four critical "
        "FSM data domains and produces one-click migration packages that are fully "
        "portable, checksummed and ready for any target system or long-term archive.",
    )
    add_para(
        doc,
        "This document describes the product architecture, neutral data schema, "
        "working reference implementation, verification results and Cloud Dynasty "
        "brand application.",
    )

    # ── 2. Problem & Evidence ──────────────────────────────────────────────
    add_heading_styled(doc, "2. Problem Statement & Evidence", 1)
    add_para(
        doc,
        "Field service operators describe a recurring pattern: tool sprawl forces "
        "manual archiving projects when switching platforms. Job history, media "
        "(photos/videos), completed forms and customer message threads are either "
        "incomplete in native exports or require VA-level effort to extract.",
    )
    add_para(doc, "Core pain signals:", bold=True)
    add_bullet(doc, "Incomplete native exports (missing media or form field values)")
    add_bullet(doc, "No single portable package containing jobs + media + forms + communications")
    add_bullet(doc, "High switching costs and fear of permanent data loss")
    add_bullet(doc, "Manual, error-prone archival projects before any migration")

    # ── 3. Solution ────────────────────────────────────────────────────────
    add_heading_styled(doc, "3. Solution Overview", 1)
    add_para(doc, "EXITRAMP FSM DATA VAULT delivers three capabilities:", bold=True)
    add_bullet(doc, "Continuous Backup — Ingest jobs, customers, forms, media assets and communications into a neutral vault on an ongoing basis.")
    add_bullet(doc, "Vendor-Neutral Storage — All entities are stored in an open, documented JSON schema with stable IDs and source-system provenance.")
    add_bullet(doc, "One-Click Migration Packages — Generate a complete, checksummed package (directory or ZIP) containing entity JSON, media files, manifest and human-readable README.")

    # ── 4. Brand ───────────────────────────────────────────────────────────
    add_heading_styled(doc, "4. Cloud Dynasty Brand Application", 1)
    add_para(
        doc,
        "EXITRAMP is branded under Cloud Dynasty identity: Eternal Luxury × "
        "Celestial Futurism × Architectural Minimalism × Digital Sovereignty.",
    )
    add_para(doc, "Signature elements used in this product:", bold=True)
    add_bullet(doc, "Product name: EXITRAMP FSM DATA VAULT")
    add_bullet(doc, "Brand: Cloud Dynasty")
    add_bullet(doc, "Tagline: Beyond Boundaries. Beyond Time.")
    add_bullet(doc, "Palette anchors: Dynasty Gold (#C8A96B), Cosmic Blue (#315D91), Nebula Violet (#6550A0), Infinite Black (#030509)")
    add_bullet(doc, "Manifest and package README carry the full brand signature")

    # ── 5. Architecture ────────────────────────────────────────────────────
    add_heading_styled(doc, "5. Technical Architecture", 1)
    add_heading_styled(doc, "5.1 Core Components", 2)
    add_bullet(doc, "DataVault — In-memory + JSON-persisted store for the five entity types; continuous upsert API; snapshot generation.")
    add_bullet(doc, "MigrationPackageBuilder — Produces a complete package directory with data/*.json, media/, manifest.json and README.md.")
    add_bullet(doc, "Neutral Schema — jobs, customers, forms, media, communications with vaultVersion, sourceSystem and stable UUIDs.")
    add_bullet(doc, "Sample Dataset + Demo Runner — End-to-end demonstration of ingest → persist → snapshot → package.")
    add_bullet(doc, "Test Suite — Assert-based verification of upsert, persist/load, sample integrity and package generation.")

    add_heading_styled(doc, "5.2 Neutral Data Model (summary)", 2)
    add_para(doc, "Every entity carries: id (UUID), vaultVersion, createdAt, updatedAt, optional sourceSystem / sourceId, and type discriminator.")
    add_para(doc, "Jobs link to customers, forms, media and communications via ID arrays. Media entries record filename, mimeType, sizeBytes and packagePath. Forms store structured field values. Communications capture channel, direction, body and timestamps.")

    # ── 6. Implementation Status ───────────────────────────────────────────
    add_heading_styled(doc, "6. Implementation & Verification", 1)
    add_para(
        doc,
        "A complete, dependency-free Node.js (plain JS) reference implementation is "
        "delivered under lib/. No external runtime packages are required beyond Node ≥ 18.",
    )
    add_para(doc, "Verification results (executed in this delivery environment):", bold=True)
    add_bullet(doc, "upsert job — PASS")
    add_bullet(doc, "persist / load round-trip — PASS")
    add_bullet(doc, "sample dataset integrity (linked entities) — PASS")
    add_bullet(doc, "migration package generation (manifest, entity counts, checksums, brand) — PASS")
    add_para(
        doc,
        "Demo output is produced under demo-output/packages/exitramp-demo-migration-package/ "
        "and contains manifest.json, README.md, data/*.json and media/ placeholders.",
    )

    # ── 7. Package Structure ───────────────────────────────────────────────
    add_heading_styled(doc, "7. Migration Package Structure", 1)
    add_para(doc, "A generated package contains:", bold=True)
    add_bullet(doc, "manifest.json — Package ID, brand, tagline, entity counts, file map, SHA-256 checksums")
    add_bullet(doc, "README.md — Human instructions for the receiving system")
    add_bullet(doc, "data/jobs.json, customers.json, forms.json, communications.json, media-index.json, snapshot.json")
    add_bullet(doc, "media/ — Binary or placeholder media files referenced by the index")

    # ── 8. How to Run ──────────────────────────────────────────────────────
    add_heading_styled(doc, "8. How to Run", 1)
    add_para(doc, "From the project root:", bold=True)
    add_para(doc, "node lib/run-tests.js          # Run verification suite", size=10)
    add_para(doc, "node lib/run-demo.js           # Full ingest → package demonstration", size=10)
    add_para(doc, "npm test / npm run demo        # Same via package.json scripts", size=10)

    # ── 9. Limitations & Next Steps ────────────────────────────────────────
    add_heading_styled(doc, "9. Limitations & Recommended Next Steps", 1)
    add_bullet(doc, "Current media handling uses placeholders when original binary files are not supplied; production integrations should stream real blobs.")
    add_bullet(doc, "No live connectors to commercial FSM APIs are included in this prototype; connector adapters are the natural next workstream.")
    add_bullet(doc, "ZIP creation is intentionally external (system zip or CI step) so the core remains dependency-free.")
    add_bullet(doc, "Recommended production path: add authenticated continuous ingest endpoints, object-store media backend, and signed package manifests.")

    # ── 10. Delivery Register ──────────────────────────────────────────────
    add_heading_styled(doc, "10. Delivery Register", 1)
    add_para(doc, "This delivery includes:", bold=True)
    add_bullet(doc, "Source code (lib/) — vault, migration package builder, sample data, demo, tests")
    add_bullet(doc, "Brand tokens (branding/cloud-dynasty-tokens.css)")
    add_bullet(doc, "Verified test results (all core assertions PASS)")
    add_bullet(doc, "Demo migration package under demo-output/")
    add_bullet(doc, "This product specification (DOCX + PDF)")
    add_bullet(doc, "Complete project ZIP for hand-off")

    # ── Footer ─────────────────────────────────────────────────────────────
    doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("CLOUD DYNASTY")
    set_run_font(run, "Georgia", 11, bold=True, color=CD_GOLD)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("EXITRAMP FSM DATA VAULT  ·  Beyond Boundaries. Beyond Time.")
    set_run_font(run, "Calibri", 9, italic=True, color=CD_VIOLET)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("Built on Vision. United by Purpose. Defined by Infinity.")
    set_run_font(run, "Calibri", 9, color=CD_MUTED)

    doc.save(DOCX_PATH)
    print(f"DOCX written: {DOCX_PATH}")
    return DOCX_PATH


if __name__ == "__main__":
    build()
