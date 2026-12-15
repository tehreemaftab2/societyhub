from dataclasses import dataclass
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from app.core.security import decode_access_token
from app.database.session import get_db
from app.models.auth_society import Role, User, UserRole
from app.models.property_resident import ResidentProfile
from app.models.operations import StaffProfile
from app.models.governance import AuditLog, Notification

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    id: int
    email: str
    full_name: str
    role: str
    society_id: Optional[int]
    resident_id: Optional[int]
    staff_id: Optional[int]


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if not creds or not creds.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    payload = decode_access_token(creds.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    user = db.query(User).filter(User.id == int(payload["sub"]), User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User inactive or not found")

    ur = db.query(UserRole).filter(UserRole.user_id == user.id).first()
    role = db.query(Role).filter(Role.id == ur.role_id).first() if ur else None
    if not role:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Role not assigned")

    res_prof = db.query(ResidentProfile).filter(ResidentProfile.user_id == user.id).first()
    stf_prof = db.query(StaffProfile).filter(StaffProfile.user_id == user.id).first()

    return CurrentUser(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=role.name,
        society_id=user.society_id,
        resident_id=res_prof.id if res_prof else None,
        staff_id=stf_prof.id if stf_prof else None,
    )


def require_roles(*allowed_roles: str):
    def dependency(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role}' is not authorized for this resource",
            )
        return user
    return dependency


def write_audit(
    db: Session,
    user: Optional[CurrentUser],
    action: str,
    entity_type: str,
    entity_id: Optional[str],
    details: str,
    society_id: Optional[int] = None,
) -> None:
    db.add(
        AuditLog(
            society_id=society_id if society_id is not None else (user.society_id if user else None),
            user_id=user.id if user else None,
            user_name=user.full_name if user else "Public Visitor",
            role_name=user.role if user else "public",
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id is not None else None,
            details=details,
        )
    )


def push_notification(
    db: Session,
    society_id: Optional[int],
    user_id: Optional[int],
    target_role: Optional[str],
    notif_type: str,
    title: str,
    message: str,
) -> None:
    db.add(
        Notification(
            society_id=society_id,
            user_id=user_id,
            target_role=target_role,
            type=notif_type,
            title=title,
            message=message,
            is_read=False,
        )
    )
