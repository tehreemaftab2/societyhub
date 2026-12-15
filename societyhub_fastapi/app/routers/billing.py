import json
import time
from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.dependencies.auth import CurrentUser, get_current_user, push_notification, require_roles, write_audit
from app.models.auth_society import Society, User
from app.models.billing_facilities import (
    FacilityBooking,
    Invoice,
    InvoiceItem,
    Payment,
    PaymentReceipt,
    PosTransaction,
    SocietyExpense,
)
from app.models.property_resident import Property, PropertyOwnership, ResidentProfile
from app.schemas.common import InvoiceCreate, PosCollectRequest
from app.services.pdf_csv import generate_csv_bytes, generate_invoice_pdf, generate_receipt_pdf

router = APIRouter(prefix="/api", tags=["Billing, POS, Receipts & Analytics"])


@router.get("/invoices")
def list_invoices(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "resident":
        return db.query(Invoice).filter(Invoice.resident_id == user.resident_id).order_by(Invoice.id.desc()).all()
    if user.role == "super_admin":
        return db.query(Invoice).order_by(Invoice.id.desc()).all()
    return db.query(Invoice).filter(Invoice.society_id == user.society_id).order_by(Invoice.id.desc()).all()


@router.post("/invoices", status_code=201)
def create_invoice(payload: InvoiceCreate, user: CurrentUser = Depends(require_roles("society_admin")), db: Session = Depends(get_db)):
    prop_id = payload.property_id
    if not prop_id:
        own = db.query(PropertyOwnership).filter(PropertyOwnership.resident_id == payload.resident_id, PropertyOwnership.is_primary.is_(True)).first()
        prop_id = own.property_id if own else None
    if not prop_id:
        raise HTTPException(status_code=400, detail="Resident has no assigned property")

    items_total = sum((it.quantity * it.unit_price for it in payload.items), Decimal("0"))
    total_amount = items_total + payload.late_fee
    inv_num = f"INV-{user.society_id}-{int(time.time()) % 100000}"

    inv = Invoice(
        society_id=user.society_id,
        property_id=prop_id,
        resident_id=payload.resident_id,
        invoice_number=inv_num,
        billing_month=payload.billing_month,
        issue_date=date.today(),
        due_date=payload.due_date,
        total_amount=total_amount,
        paid_amount=Decimal("0"),
        late_fee=payload.late_fee,
        status="Unpaid",
        notes=payload.notes,
    )
    db.add(inv)
    db.flush()
    for it in payload.items:
        db.add(
            InvoiceItem(
                invoice_id=inv.id,
                billing_category_id=it.billing_category_id,
                description=it.description,
                quantity=it.quantity,
                unit_price=it.unit_price,
                line_total=it.quantity * it.unit_price,
            )
        )
    write_audit(db, user, "CREATE_INVOICE", "invoices", str(inv.id), f"Issued {inv_num}")
    db.commit()
    return {"id": inv.id, "invoice_number": inv_num, "total_amount": float(total_amount)}


@router.post("/pos/collect", status_code=201)
def pos_collect(payload: PosCollectRequest, user: CurrentUser = Depends(require_roles("society_admin")), db: Session = Depends(get_db)):
    if payload.payment_method not in {"Cash", "Bank Transfer (Verified)"}:
        raise HTTPException(status_code=400, detail="Unsupported payment method")

    if payload.idempotency_key:
        existing_pos = db.query(PosTransaction).filter(PosTransaction.idempotency_key == payload.idempotency_key).first()
        if existing_pos:
            raise HTTPException(status_code=409, detail="Duplicate payment prevented")

    invoices = (
        db.query(Invoice)
        .filter(
            Invoice.id.in_(payload.invoice_ids),
            Invoice.society_id == user.society_id,
            Invoice.resident_id == payload.resident_id,
        )
        .order_by(Invoice.due_date.asc())
        .all()
    )
    if len(invoices) != len(payload.invoice_ids):
        raise HTTPException(status_code=400, detail="Invalid invoice selection for resident")

    total_due = sum((inv.total_amount - inv.paid_amount for inv in invoices), Decimal("0"))
    if total_due <= 0:
        raise HTTPException(status_code=400, detail="Selected invoices are already fully paid")
    if payload.amount > total_due + Decimal("0.01"):
        raise HTTPException(status_code=400, detail="Payment exceeds outstanding invoice balance")

    tx_code = f"POS-{int(time.time())}"
    remaining = payload.amount
    receipts = []

    for inv in invoices:
        if remaining <= Decimal("0.00"):
            break
        due = inv.total_amount - inv.paid_amount
        if due <= 0:
            continue
        applied = min(remaining, due)
        remaining -= applied
        inv.paid_amount += applied
        inv.status = "Paid" if inv.paid_amount >= inv.total_amount else "Partially Paid"

        pay = Payment(
            society_id=user.society_id,
            invoice_id=inv.id,
            resident_id=payload.resident_id,
            collected_by_id=user.id,
            payment_reference=f"PAY-{inv.id}-{int(time.time()) % 100000}",
            amount=applied,
            payment_method=payload.payment_method,
            notes=payload.notes,
        )
        db.add(pay)
        db.flush()

        rcp = PaymentReceipt(
            society_id=user.society_id,
            payment_id=pay.id,
            invoice_id=inv.id,
            resident_id=payload.resident_id,
            receipt_number=f"RCP-{user.society_id}-{pay.id:05d}",
            amount=applied,
            payment_method=payload.payment_method,
        )
        db.add(rcp)
        receipts.append({"receipt_number": rcp.receipt_number, "amount": float(applied)})

    db.add(
        PosTransaction(
            society_id=user.society_id,
            cashier_id=user.id,
            resident_id=payload.resident_id,
            transaction_code=tx_code,
            idempotency_key=payload.idempotency_key or tx_code,
            total_amount=payload.amount,
            payment_method=payload.payment_method,
            invoice_ids_json=json.dumps(payload.invoice_ids),
        )
    )
    res_prof = db.query(ResidentProfile).filter(ResidentProfile.id == payload.resident_id).first()
    if res_prof:
        push_notification(db, user.society_id, res_prof.user_id, "resident", "payment", "Receipt Generated", f"Paid ${payload.amount} via {payload.payment_method}.")
    write_audit(db, user, "POS_COLLECTION", "pos_transactions", tx_code, f"Collected ${payload.amount}")
    db.commit()
    return {"transaction_code": tx_code, "receipts": receipts}


@router.get("/receipts/{receipt_id}/pdf")
def download_receipt_pdf(receipt_id: int, user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    rcp = db.query(PaymentReceipt).filter(PaymentReceipt.id == receipt_id).first()
    if not rcp or (user.role == "resident" and rcp.resident_id != user.resident_id) or (user.role != "super_admin" and rcp.society_id != user.society_id):
        raise HTTPException(status_code=404, detail="Receipt not found")
    pdf_bytes = generate_receipt_pdf(
        {
            "receipt_number": rcp.receipt_number,
            "invoice_id": rcp.invoice_id,
            "amount": f"${rcp.amount}",
            "payment_method": rcp.payment_method,
            "issued_at": str(rcp.issued_at),
        }
    )
    return Response(content=pdf_bytes, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename={rcp.receipt_number}.pdf"})


@router.get("/analytics")
def get_analytics(user: CurrentUser = Depends(require_roles("super_admin", "society_admin")), db: Session = Depends(get_db)):
    soc_filter = [] if user.role == "super_admin" else [Invoice.society_id == user.society_id]
    total_billed = db.query(func.coalesce(func.sum(Invoice.total_amount), 0)).filter(*soc_filter).scalar()
    total_collected = db.query(func.coalesce(func.sum(Invoice.paid_amount), 0)).filter(*soc_filter).scalar()
    exp_filter = [] if user.role == "super_admin" else [SocietyExpense.society_id == user.society_id]
    total_expenses = db.query(func.coalesce(func.sum(SocietyExpense.amount), 0)).filter(*exp_filter).scalar()

    return {
        "total_societies": db.query(Society).count(),
        "total_properties": db.query(Property).filter(*([] if user.role == "super_admin" else [Property.society_id == user.society_id])).count(),
        "total_residents": db.query(ResidentProfile).filter(*([] if user.role == "super_admin" else [ResidentProfile.society_id == user.society_id])).count(),
        "facility_bookings": db.query(FacilityBooking).filter(*([] if user.role == "super_admin" else [FacilityBooking.society_id == user.society_id])).count(),
        "total_billed": float(total_billed),
        "total_collected": float(total_collected),
        "total_expenses": float(total_expenses),
        "net_balance": float(total_collected) - float(total_expenses),
    }


@router.get("/analytics/export/csv")
def export_analytics_csv(user: CurrentUser = Depends(require_roles("super_admin", "society_admin")), db: Session = Depends(get_db)):
    summary = get_analytics(user=user, db=db)
    csv_bytes = generate_csv_bytes([summary])
    return Response(content=csv_bytes, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=societyhub_analytics.csv"})
