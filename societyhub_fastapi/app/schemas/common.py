from typing import List, Optional
from datetime import date
from decimal import Decimal
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class RegisterResidentRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(min_length=5, max_length=40)
    password: str = Field(min_length=8, max_length=128)
    society_id: int


class SocietyCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    code: str = Field(min_length=2, max_length=40)
    address: str
    city: str
    state: str
    postal_code: str = "00000"
    contact_email: EmailStr
    contact_phone: str = ""
    total_units: int = Field(ge=0, default=0)


class UserCreate(BaseModel):
    full_name: str
    email: EmailStr
    phone: str
    password: str = Field(min_length=8)
    role_name: str
    society_id: Optional[int] = None
    designation: Optional[str] = "Maintenance Technician"
    department: Optional[str] = "Operations"


class PropertyCreate(BaseModel):
    block_id: Optional[int] = None
    street_id: Optional[int] = None
    property_number: str
    property_type: str = "Apartment"
    floor_number: int = 1
    area_sqft: Decimal = Decimal("1200")
    bedrooms: int = 2
    monthly_dues: Decimal = Decimal("180")


class VisitorPreRegCreate(BaseModel):
    visitor_name: str
    visitor_phone: str
    purpose: str
    expected_date: date
    expected_time: str = "12:00"
    vehicle_plate: Optional[str] = None
    property_id: Optional[int] = None
    resident_id: Optional[int] = None


class InvoiceItemInput(BaseModel):
    billing_category_id: Optional[int] = None
    description: str
    quantity: Decimal = Decimal("1")
    unit_price: Decimal = Field(gt=0)


class InvoiceCreate(BaseModel):
    resident_id: int
    property_id: Optional[int] = None
    billing_month: str
    due_date: date
    late_fee: Decimal = Decimal("0")
    notes: Optional[str] = ""
    items: List[InvoiceItemInput]


class PosCollectRequest(BaseModel):
    resident_id: int
    invoice_ids: List[int] = Field(min_length=1)
    amount: Decimal = Field(gt=0)
    payment_method: str
    idempotency_key: Optional[str] = None
    notes: Optional[str] = ""


class FacilityBookingCreate(BaseModel):
    facility_id: int
    booking_date: date
    start_time: str
    end_time: str
    purpose: str
    resident_id: Optional[int] = None


class ContactInquiryRequest(BaseModel):
    name: str = Field(min_length=2)
    email: EmailStr
    phone: Optional[str] = ""
    society_name: Optional[str] = ""
    message: str = Field(min_length=5)
