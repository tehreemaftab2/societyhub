import csv
import io
from typing import Any, Dict, List
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


def generate_csv_bytes(rows: List[Dict[str, Any]]) -> bytes:
    if not rows:
        return b""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue().encode("utf-8")


def generate_receipt_pdf(receipt_data: Dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, 740, "SOCIETYHUB OFFICIAL PAYMENT RECEIPT")
    c.setFont("Helvetica", 11)
    y = 700
    for key, val in receipt_data.items():
        label = key.replace("_", " ").title()
        c.drawString(50, y, f"{label}: {val}")
        y -= 22
    c.showPage()
    c.save()
    return buf.getvalue()


def generate_invoice_pdf(invoice_data: Dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, 740, f"SOCIETYHUB INVOICE — {invoice_data.get('invoice_number', '')}")
    c.setFont("Helvetica", 11)
    y = 700
    for key, val in invoice_data.items():
        if key == "items":
            continue
        c.drawString(50, y, f"{key.replace('_', ' ').title()}: {val}")
        y -= 20
    c.showPage()
    c.save()
    return buf.getvalue()
