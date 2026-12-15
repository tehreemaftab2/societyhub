from typing import Optional
from decimal import Decimal
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database.base import Base, TimestampMixin


class Block(Base, TimestampMixin):
    __tablename__ = "blocks"
    __table_args__ = (UniqueConstraint("society_id", "name", name="uq_block_society_name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    total_floors: Mapped[int] = mapped_column(Integer, default=1, nullable=False)


class Street(Base, TimestampMixin):
    __tablename__ = "streets"
    __table_args__ = (UniqueConstraint("society_id", "name", name="uq_street_society_name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    block_id: Mapped[Optional[int]] = mapped_column(ForeignKey("blocks.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(120), nullable=False)


class Property(Base, TimestampMixin):
    __tablename__ = "properties"
    __table_args__ = (UniqueConstraint("society_id", "property_number", name="uq_property_number"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    block_id: Mapped[Optional[int]] = mapped_column(ForeignKey("blocks.id", ondelete="SET NULL"))
    street_id: Mapped[Optional[int]] = mapped_column(ForeignKey("streets.id", ondelete="SET NULL"))
    property_number: Mapped[str] = mapped_column(String(40), nullable=False)
    property_type: Mapped[str] = mapped_column(String(60), default="Apartment", nullable=False)
    floor_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    area_sqft: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=1200, nullable=False)
    bedrooms: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="Occupied", nullable=False)
    monthly_dues: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=150, nullable=False)


class ResidentProfile(Base, TimestampMixin):
    __tablename__ = "resident_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    resident_code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    national_id: Mapped[Optional[str]] = mapped_column(String(60))
    emergency_contact: Mapped[Optional[str]] = mapped_column(String(50))
    occupation: Mapped[Optional[str]] = mapped_column(String(100))
    move_in_date: Mapped[Optional[Date]] = mapped_column(Date)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="Active", nullable=False)


class PropertyOwnership(Base, TimestampMixin):
    __tablename__ = "property_ownerships"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), nullable=False)
    resident_id: Mapped[int] = mapped_column(ForeignKey("resident_profiles.id", ondelete="CASCADE"), nullable=False)
    ownership_type: Mapped[str] = mapped_column(String(40), default="Owner", nullable=False)
    start_date: Mapped[Date] = mapped_column(Date, nullable=False)
    end_date: Mapped[Optional[Date]] = mapped_column(Date)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class FamilyMember(Base, TimestampMixin):
    __tablename__ = "family_members"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    resident_id: Mapped[int] = mapped_column(ForeignKey("resident_profiles.id", ondelete="CASCADE"), nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    relationship: Mapped[str] = mapped_column(String(60), nullable=False)
    age: Mapped[Optional[int]] = mapped_column(Integer)
    phone: Mapped[Optional[str]] = mapped_column(String(40))


class Vehicle(Base, TimestampMixin):
    __tablename__ = "vehicles"
    __table_args__ = (UniqueConstraint("society_id", "plate_number", name="uq_vehicle_plate"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    resident_id: Mapped[int] = mapped_column(ForeignKey("resident_profiles.id", ondelete="CASCADE"), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String(40), nullable=False)
    make_model: Mapped[str] = mapped_column(String(100), nullable=False)
    plate_number: Mapped[str] = mapped_column(String(40), nullable=False)
    color: Mapped[str] = mapped_column(String(40), nullable=False)


class ParkingSlot(Base, TimestampMixin):
    __tablename__ = "parking_slots"
    __table_args__ = (UniqueConstraint("society_id", "slot_code", name="uq_parking_slot"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    block_id: Mapped[Optional[int]] = mapped_column(ForeignKey("blocks.id", ondelete="SET NULL"))
    slot_code: Mapped[str] = mapped_column(String(40), nullable=False)
    slot_type: Mapped[str] = mapped_column(String(40), default="Covered", nullable=False)
    is_occupied: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class ParkingAllocation(Base, TimestampMixin):
    __tablename__ = "parking_allocations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True, nullable=False)
    parking_slot_id: Mapped[int] = mapped_column(ForeignKey("parking_slots.id", ondelete="CASCADE"), nullable=False)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), nullable=False)
    vehicle_id: Mapped[Optional[int]] = mapped_column(ForeignKey("vehicles.id", ondelete="SET NULL"))
    allocated_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    released_at: Mapped[Optional[DateTime]] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(30), default="Active", nullable=False)
