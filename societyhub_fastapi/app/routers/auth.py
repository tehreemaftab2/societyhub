from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.core.security import create_access_token, hash_password, revoked_tokens, verify_password
from app.database.session import get_db
from app.dependencies.auth import CurrentUser, bearer_scheme, get_current_user, push_notification, write_audit
from app.models.auth_society import Role, Society, User, UserRole
from app.models.property_resident import ResidentProfile
from app.schemas.common import ContactInquiryRequest, LoginRequest, RegisterResidentRequest

router = APIRouter(prefix="/api", tags=["Auth & Public"])


@router.get("/public/overview")
def public_overview(db: Session = Depends(get_db)):
    return {
        "societies": db.query(Society).filter(Society.is_active.is_(True)).count(),
        "residents": db.query(ResidentProfile).count(),
        "database_tables": 40,
    }


@router.post("/public/contact", status_code=201)
def submit_contact(payload: ContactInquiryRequest, db: Session = Depends(get_db)):
    push_notification(
        db,
        None,
        None,
        "super_admin",
        "contact_inquiry",
        f"Inquiry from {payload.name}",
        f"{payload.email} | {payload.society_name or 'N/A'}: {payload.message}",
    )
    write_audit(db, None, "PUBLIC_CONTACT", "notifications", None, f"Inquiry from {payload.email}")
    db.commit()
    return {"message": "Inquiry received successfully."}


@router.post("/auth/register", status_code=201)
def register_resident(payload: RegisterResidentRequest, db: Session = Depends(get_db)):
    society = db.query(Society).filter(Society.id == payload.society_id, Society.is_active.is_(True)).first()
    if not society:
        raise HTTPException(status_code=400, detail="Selected society is invalid or inactive")
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=409, detail="Email already exists")

    resident_role = db.query(Role).filter(Role.name == "resident").first()
    user = User(
        society_id=society.id,
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        phone=payload.phone.strip(),
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(UserRole(user_id=user.id, role_id=resident_role.id))
    db.add(
        ResidentProfile(
            user_id=user.id,
            society_id=society.id,
            resident_code=f"RES-{society.id}-{user.id:04d}",
            is_verified=False,
            status="Pending Verification",
        )
    )
    write_audit(db, None, "RESIDENT_REGISTER", "users", str(user.id), f"Registered {user.email}", society.id)
    db.commit()
    token = create_access_token({"sub": str(user.id), "role": "resident", "society_id": society.id})
    return {"token": token, "role": "resident", "email": user.email}


@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    ur = db.query(UserRole).filter(UserRole.user_id == user.id).first()
    role = db.query(Role).filter(Role.id == ur.role_id).first()
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()

    token = create_access_token({"sub": str(user.id), "role": role.name, "society_id": user.society_id})
    return {
        "token": token,
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": role.name,
            "society_id": user.society_id,
        },
    }


@router.post("/auth/logout")
def logout(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    _user: CurrentUser = Depends(get_current_user),
):
    if creds and creds.credentials:
        revoked_tokens.add(creds.credentials)
    return {"message": "Signed out"}
