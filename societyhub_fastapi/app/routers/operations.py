import random
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.dependencies.auth import CurrentUser, get_current_user, push_notification, require_roles, write_audit
from app.models.visitor_security import SecurityIncident, VisitorEntry, VisitorPreRegistration
from app.models.operations import Complaint, MaintenanceAssignment, MaintenanceRequest
from app.models.billing_facilities import Facility, FacilityBooking
from app.models.governance import AuditLog, Notification
from app.models.property_resident import PropertyOwnership
from app.schemas.common import FacilityBookingCreate, VisitorPreRegCreate

router = APIRouter(prefix="/api", tags=["Visitors, Maintenance & Facilities"])


@router.post("/visitors/pre-registrations", status_code=201)
def pre_register_visitor(payload: VisitorPreRegCreate, user: CurrentUser = Depends(require_roles("resident", "society_admin")), db: Session = Depends(get_db)):
    res_id = user.resident_id if user.role == "resident" else payload.resident_id
    if not res_id:
        raise HTTPException(status_code=400, detail="Resident profile required")
    prop_id = payload.property_id
    if not prop_id:
        own = db.query(PropertyOwnership).filter(PropertyOwnership.resident_id == res_id, PropertyOwnership.is_primary.is_(True)).first()
        prop_id = own.property_id if own else None
    if not prop_id:
        raise HTTPException(status_code=400, detail="No property assigned")

    pass_code = f"SH-{random.randint(1000, 9999)}"
    pre = VisitorPreRegistration(
        society_id=user.society_id,
        property_id=prop_id,
        resident_id=res_id,
        visitor_name=payload.visitor_name,
        visitor_phone=payload.visitor_phone,
        purpose=payload.purpose,
        expected_date=payload.expected_date,
        expected_time=payload.expected_time,
        pass_code=pass_code,
        vehicle_plate=payload.vehicle_plate,
    )
    db.add(pre)
    db.flush()
    write_audit(db, user, "PRE_REGISTER_VISITOR", "visitor_pre_registrations", str(pre.id), f"Issued {pass_code}")
    db.commit()
    return {"id": pre.id, "pass_code": pass_code}


@router.post("/visitors/check-in", status_code=201)
def visitor_check_in(pass_code: str, user: CurrentUser = Depends(require_roles("security_guard", "society_admin")), db: Session = Depends(get_db)):
    pre = db.query(VisitorPreRegistration).filter(
        VisitorPreRegistration.society_id == user.society_id,
        VisitorPreRegistration.pass_code == pass_code.upper(),
    ).first()
    if not pre:
        raise HTTPException(status_code=404, detail="Visitor pass not found")
    entry = VisitorEntry(
        society_id=user.society_id,
        pre_registration_id=pre.id,
        property_id=pre.property_id,
        guard_id=user.id,
        visitor_name=pre.visitor_name,
        visitor_phone=pre.visitor_phone,
        purpose=pre.purpose,
        pass_code=pre.pass_code,
        status="Inside",
    )
    pre.status = "Checked In"
    db.add(entry)
    db.flush()
    write_audit(db, user, "VISITOR_ENTRY", "visitor_entries", str(entry.id), f"Checked in {pre.visitor_name}")
    db.commit()
    return {"id": entry.id, "status": "Inside"}


@router.post("/visitors/check-out/{entry_id}")
def visitor_check_out(entry_id: int, user: CurrentUser = Depends(require_roles("security_guard", "society_admin")), db: Session = Depends(get_db)):
    entry = db.query(VisitorEntry).filter(VisitorEntry.id == entry_id, VisitorEntry.society_id == user.society_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Visitor entry not found")
    entry.status = "Exited"
    entry.exit_time = datetime.now(timezone.utc)
    entry.exit_guard_id = user.id
    write_audit(db, user, "VISITOR_EXIT", "visitor_entries", str(entry.id), f"Checked out {entry.visitor_name}")
    db.commit()
    return {"status": "Exited"}


@router.post("/facilities/bookings", status_code=201)
def create_facility_booking(payload: FacilityBookingCreate, user: CurrentUser = Depends(require_roles("resident", "society_admin")), db: Session = Depends(get_db)):
    if payload.start_time >= payload.end_time:
        raise HTTPException(status_code=400, detail="End time must be after start time")
    facility = db.query(Facility).filter(Facility.id == payload.facility_id, Facility.society_id == user.society_id).first()
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found")

    overlap = db.query(FacilityBooking).filter(
        FacilityBooking.facility_id == payload.facility_id,
        FacilityBooking.booking_date == payload.booking_date,
        FacilityBooking.status.in_(["Pending", "Approved"]),
        FacilityBooking.end_time > payload.start_time,
        FacilityBooking.start_time < payload.end_time,
    ).first()
    if overlap:
        raise HTTPException(status_code=409, detail="Overlapping booking exists for this facility and date")

    res_id = user.resident_id if user.role == "resident" else payload.resident_id
    booking = FacilityBooking(
        society_id=user.society_id,
        facility_id=facility.id,
        resident_id=res_id,
        booking_date=payload.booking_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        purpose=payload.purpose,
        total_fee=facility.hourly_rate,
        status="Pending",
    )
    db.add(booking)
    db.flush()
    push_notification(db, user.society_id, None, "society_admin", "booking", "New Facility Booking", f"{facility.name} requested on {payload.booking_date}")
    write_audit(db, user, "CREATE_BOOKING", "facility_bookings", str(booking.id), f"Booked {facility.name}")
    db.commit()
    return {"id": booking.id, "status": "Pending"}


@router.get("/audit-logs")
def get_audit_logs(user: CurrentUser = Depends(require_roles("super_admin", "society_admin")), db: Session = Depends(get_db)):
    q = db.query(AuditLog)
    if user.role != "super_admin":
        q = q.filter(AuditLog.society_id == user.society_id)
    return q.order_by(AuditLog.id.desc()).limit(100).all()


@router.get("/notifications")
def get_notifications(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Notification)
    if user.role != "super_admin":
        q = q.filter(Notification.society_id == user.society_id)
    return q.order_by(Notification.id.desc()).limit(50).all()


@router.get("/complaints")
def list_complaints(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "resident":
        return db.query(Complaint).filter(Complaint.resident_id == user.resident_id).all()
    if user.role == "staff":
        return db.query(Complaint).filter(Complaint.assigned_staff_id == user.staff_id).all()
    return db.query(Complaint).filter(Complaint.society_id == user.society_id).all()


@router.get("/maintenance/requests")
def list_maintenance(user: CurrentUser = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "resident":
        return db.query(MaintenanceRequest).filter(MaintenanceRequest.resident_id == user.resident_id).all()
    if user.role == "staff":
        return db.query(MaintenanceAssignment).filter(MaintenanceAssignment.staff_id == user.staff_id).all()
    return db.query(MaintenanceRequest).filter(MaintenanceRequest.society_id == user.society_id).all()


@router.get("/security/incidents")
def list_incidents(user: CurrentUser = Depends(require_roles("society_admin", "security_guard")), db: Session = Depends(get_db)):
    return db.query(SecurityIncident).filter(SecurityIncident.society_id == user.society_id).all()
