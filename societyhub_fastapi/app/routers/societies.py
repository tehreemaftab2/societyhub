from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.security import hash_password
from app.database.session import get_db
from app.dependencies.auth import CurrentUser, require_roles, write_audit
from app.models.auth_society import Role, Society, User, UserRole
from app.models.property_resident import Property, ResidentProfile
from app.models.operations import StaffProfile
from app.schemas.common import PropertyCreate, SocietyCreate, UserCreate

router = APIRouter(prefix="/api", tags=["Societies, Users & Properties"])


@router.get("/societies")
def list_societies(user: CurrentUser = Depends(require_roles("super_admin", "society_admin")), db: Session = Depends(get_db)):
    if user.role == "super_admin":
        return db.query(Society).order_by(Society.id.desc()).all()
    return db.query(Society).filter(Society.id == user.society_id).all()


@router.post("/societies", status_code=201)
def create_society(payload: SocietyCreate, user: CurrentUser = Depends(require_roles("super_admin")), db: Session = Depends(get_db)):
    if db.query(Society).filter(Society.code == payload.code.upper()).first():
        raise HTTPException(status_code=409, detail="Society code already exists")
    soc = Society(**payload.model_dump(), is_active=True)
    soc.code = payload.code.upper()
    db.add(soc)
    db.flush()
    write_audit(db, user, "CREATE_SOCIETY", "societies", str(soc.id), f"Created {soc.name}")
    db.commit()
    return {"id": soc.id, "code": soc.code}


@router.post("/users", status_code=201)
def create_user(payload: UserCreate, user: CurrentUser = Depends(require_roles("super_admin", "society_admin")), db: Session = Depends(get_db)):
    if user.role == "society_admin" and payload.role_name not in {"resident", "security_guard", "staff"}:
        raise HTTPException(status_code=403, detail="Society Admin can only create Resident, Security Guard, or Staff accounts")
    target_society = payload.society_id if user.role == "super_admin" else user.society_id
    role = db.query(Role).filter(Role.name == payload.role_name).first()
    if not role:
        raise HTTPException(status_code=400, detail="Invalid role")

    new_user = User(
        society_id=target_society,
        full_name=payload.full_name,
        email=payload.email.lower(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(new_user)
    db.flush()
    db.add(UserRole(user_id=new_user.id, role_id=role.id))
    if payload.role_name == "resident":
        db.add(ResidentProfile(user_id=new_user.id, society_id=target_society, resident_code=f"RES-{target_society}-{new_user.id:04d}"))
    elif payload.role_name == "staff":
        from datetime import date
        db.add(StaffProfile(user_id=new_user.id, society_id=target_society, staff_code=f"STF-{target_society}-{new_user.id:03d}", designation=payload.designation or "Technician", department=payload.department or "Operations", joining_date=date.today()))
    write_audit(db, user, "CREATE_USER", "users", str(new_user.id), f"Provisioned {payload.role_name}", target_society)
    db.commit()
    return {"id": new_user.id, "role": payload.role_name}


@router.get("/properties")
def list_properties(user: CurrentUser = Depends(require_roles("super_admin", "society_admin", "security_guard")), db: Session = Depends(get_db)):
    if user.role == "super_admin":
        return db.query(Property).all()
    return db.query(Property).filter(Property.society_id == user.society_id).all()


@router.post("/properties", status_code=201)
def create_property(payload: PropertyCreate, user: CurrentUser = Depends(require_roles("society_admin")), db: Session = Depends(get_db)):
    prop = Property(society_id=user.society_id, **payload.model_dump(), status="Vacant")
    db.add(prop)
    db.flush()
    write_audit(db, user, "CREATE_PROPERTY", "properties", str(prop.id), f"Created unit {prop.property_number}")
    db.commit()
    return {"id": prop.id, "property_number": prop.property_number}
