from typing import Optional
from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database.base import Base, TimestampMixin


class VisitorPreRegistration(Base, TimestampMixin):
    __tablename__ = "visitor_pre_registrations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), nullable=False)
    resident_id: Mapped[int] = mapped_column(ForeignKey("resident_profiles.id", ondelete="CASCADE"), nullable=False)
    visitor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    visitor_phone: Mapped[str] = mapped_column(String(40), nullable=False)
    purpose: Mapped[str] = mapped_column(String(120), nullable=False)
    expected_date: Mapped[Date] = mapped_column(Date, nullable=False)
    expected_time: Mapped[str] = mapped_column(String(20), nullable=False)
    pass_code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    vehicle_plate: Mapped[Optional[str]] = mapped_column(String(40))
    approval_status: Mapped[str] = mapped_column(String(30), default="Approved", nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Expected", nullable=False)


class VisitorEntry(Base, TimestampMixin):
    __tablename__ = "visitor_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    pre_registration_id: Mapped[Optional[int]] = mapped_column(ForeignKey("visitor_pre_registrations.id", ondelete="SET NULL"))
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), nullable=False)
    guard_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    exit_guard_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    visitor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    visitor_phone: Mapped[str] = mapped_column(String(40), nullable=False)
    purpose: Mapped[str] = mapped_column(String(120), nullable=False)
    pass_code: Mapped[Optional[str]] = mapped_column(String(30))
    entry_time: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    exit_time: Mapped[Optional[DateTime]] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(30), default="Inside", nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)


class SecurityShift(Base, TimestampMixin):
    __tablename__ = "security_shifts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    guard_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    gate_name: Mapped[str] = mapped_column(String(80), nullable=False)
    shift_date: Mapped[Date] = mapped_column(Date, nullable=False)
    start_time: Mapped[str] = mapped_column(String(20), nullable=False)
    end_time: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Scheduled", nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)


class SecurityIncident(Base, TimestampMixin):
    __tablename__ = "security_incidents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    reported_by_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    severity: Mapped[str] = mapped_column(String(30), default="Medium", nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Open", nullable=False)
    resolved_at: Mapped[Optional[DateTime]] = mapped_column(DateTime(timezone=True))
