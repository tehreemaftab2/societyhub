"""Safe idempotent demo data seeder for SocietyHub MySQL 8."""
from datetime import date
from decimal import Decimal
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models.auth_society import Role, Society, User, UserRole
from app.models.property_resident import Block, Property, PropertyOwnership, ResidentProfile
from app.models.operations import ComplaintCategory, MaintenanceCategory, StaffProfile
from app.models.billing_facilities import BillingCategory, Facility, Invoice, InvoiceItem


def seed_demo() -> None:
    db = SessionLocal()
    try:
        if db.query(Role).first():
            print("Demo roles already seeded; preserving existing records.")
            return

        roles = [
            Role(name="super_admin", display_name="Super Admin", description="Platform administrator"),
            Role(name="society_admin", display_name="Society Admin", description="Community administrator"),
            Role(name="resident", display_name="Resident", description="Homeowner or tenant"),
            Role(name="security_guard", display_name="Security Guard", description="Gate officer"),
            Role(name="staff", display_name="Staff", description="Maintenance & facility staff"),
        ]
        db.add_all(roles)
        db.flush()
        role_map = {r.name: r.id for r in roles}

        s1 = Society(
            name="Oakridge Heights Residency",
            code="SOC-OAK-01",
            address="420 Oakridge Boulevard",
            city="Austin",
            state="TX",
            postal_code="78704",
            contact_email="office@oakridgeheights.org",
            contact_phone="+1 (512) 555-0148",
            total_units=120,
            is_active=True,
        )
        db.add(s1)
        db.flush()

        accounts = [
            (None, "Aarav Mehta", "superadmin@societyhub.com", "+1 512 555 0100", "Admin@123", "super_admin"),
            (s1.id, "Elena Vance", "societyadmin@societyhub.com", "+1 512 555 0112", "Society@123", "society_admin"),
            (s1.id, "Maya Lin", "resident@societyhub.com", "+1 512 555 0134", "Resident@123", "resident"),
            (s1.id, "Marcus Thorne", "guard@societyhub.com", "+1 512 555 0177", "Guard@123", "security_guard"),
            (s1.id, "Carlos Rivera", "staff@societyhub.com", "+1 512 555 0188", "Staff@123", "staff"),
        ]
        users = {}
        for soc_id, name, email, phone, pwd, rname in accounts:
            u = User(society_id=soc_id, full_name=name, email=email, phone=phone, password_hash=hash_password(pwd), is_active=True)
            db.add(u)
            db.flush()
            db.add(UserRole(user_id=u.id, role_id=role_map[rname]))
            users[rname] = u

        block = Block(society_id=s1.id, name="Tower A", total_floors=12)
        db.add(block)
        db.flush()
        prop = Property(society_id=s1.id, block_id=block.id, property_number="A-402", property_type="Apartment", floor_number=4, area_sqft=Decimal("1450"), bedrooms=3, status="Occupied", monthly_dues=Decimal("220"))
        db.add(prop)
        db.flush()

        res_prof = ResidentProfile(user_id=users["resident"].id, society_id=s1.id, resident_code="RES-OAK-101", occupation="Architect", move_in_date=date(2024, 3, 15))
        db.add(res_prof)
        db.flush()
        db.add(PropertyOwnership(society_id=s1.id, property_id=prop.id, resident_id=res_prof.id, ownership_type="Owner", start_date=date(2024, 3, 15)))
        db.add(StaffProfile(user_id=users["staff"].id, society_id=s1.id, staff_code="STF-OAK-07", designation="Senior Technician", department="Engineering", joining_date=date(2023, 9, 1)))
        db.add(ComplaintCategory(society_id=s1.id, name="Electrical & Lighting"))
        db.add(MaintenanceCategory(society_id=s1.id, name="HVAC & Ventilation", sla_hours=12))
        db.add(BillingCategory(society_id=s1.id, name="Monthly Maintenance", default_amount=Decimal("220"), is_recurring=True))
        db.add(Facility(society_id=s1.id, name="Skyline Clubhouse Lounge", description="Private event lounge", capacity=45, hourly_rate=Decimal("50")))

        inv = Invoice(society_id=s1.id, property_id=prop.id, resident_id=res_prof.id, invoice_number="INV-OAK-202612-001", billing_month="2026-12", issue_date=date(2026, 12, 1), due_date=date(2026, 12, 20), total_amount=Decimal("220"), paid_amount=Decimal("0"), status="Unpaid")
        db.add(inv)
        db.flush()
        db.add(InvoiceItem(invoice_id=inv.id, description="Monthly Maintenance", quantity=Decimal("1"), unit_price=Decimal("220"), line_total=Decimal("220")))

        db.commit()
        print("SocietyHub demo seed complete.")
    finally:
        db.close()


if __name__ == "__main__":
    seed_demo()
