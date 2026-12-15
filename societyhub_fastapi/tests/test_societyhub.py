import os
from datetime import date
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

from app.core.security import hash_password
from app.database.base import Base
from app.database.session import get_db
from app.main import app
import app.models  # noqa: F401
from app.models.auth_society import Role, Society, User, UserRole
from app.models.property_resident import Property, PropertyOwnership, ResidentProfile
from app.models.billing_facilities import Facility, Invoice, InvoiceItem

TEST_DB_URL = os.getenv("TEST_DATABASE_URL", "mysql+pymysql://societyhub_user:password@localhost:3306/societyhub_test_db")


@pytest.fixture(scope="module")
def test_client():
    engine = create_engine(TEST_DB_URL, pool_pre_ping=True)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    db = TestingSession()
    roles = [Role(name=r, display_name=r.title(), description=r) for r in ["super_admin", "society_admin", "resident", "security_guard", "staff"]]
    db.add_all(roles)
    db.flush()
    rmap = {r.name: r.id for r in roles}

    s1 = Society(name="Test Society 1", code="TST-1", address="1 Way", city="Austin", state="TX", postal_code="78701", contact_email="a@t.org", contact_phone="123")
    s2 = Society(name="Test Society 2", code="TST-2", address="2 Way", city="Austin", state="TX", postal_code="78702", contact_email="b@t.org", contact_phone="456")
    db.add_all([s1, s2])
    db.flush()

    u_super = User(society_id=None, full_name="Super", email="super@t.org", phone="1", password_hash=hash_password("Pass@1234"))
    u_admin1 = User(society_id=s1.id, full_name="Admin1", email="admin1@t.org", phone="2", password_hash=hash_password("Pass@1234"))
    u_res1 = User(society_id=s1.id, full_name="Res1", email="res1@t.org", phone="3", password_hash=hash_password("Pass@1234"))
    u_guard1 = User(society_id=s1.id, full_name="Guard1", email="guard1@t.org", phone="4", password_hash=hash_password("Pass@1234"))
    db.add_all([u_super, u_admin1, u_res1, u_guard1])
    db.flush()
    db.add_all([
        UserRole(user_id=u_super.id, role_id=rmap["super_admin"]),
        UserRole(user_id=u_admin1.id, role_id=rmap["society_admin"]),
        UserRole(user_id=u_res1.id, role_id=rmap["resident"]),
        UserRole(user_id=u_guard1.id, role_id=rmap["security_guard"]),
    ])
    prop = Property(society_id=s1.id, property_number="A-101")
    db.add(prop)
    db.flush()
    rp = ResidentProfile(user_id=u_res1.id, society_id=s1.id, resident_code="RES-T-1")
    db.add(rp)
    db.flush()
    db.add(PropertyOwnership(society_id=s1.id, property_id=prop.id, resident_id=rp.id, start_date=date.today()))
    db.add(Facility(society_id=s1.id, name="Clubhouse", description="Main hall", hourly_rate=Decimal("50")))
    inv = Invoice(society_id=s1.id, property_id=prop.id, resident_id=rp.id, invoice_number="INV-T-1", billing_month="2026-12", issue_date=date.today(), due_date=date.today(), total_amount=Decimal("200"), paid_amount=Decimal("0"))
    db.add(inv)
    db.flush()
    db.add(InvoiceItem(invoice_id=inv.id, description="Maintenance", quantity=Decimal("1"), unit_price=Decimal("200"), line_total=Decimal("200")))
    db.commit()
    db.close()

    with TestClient(app) as client:
        yield client, engine
    app.dependency_overrides.clear()


def test_exact_40_tables(test_client):
    _, engine = test_client
    tables = inspect(engine).get_table_names()
    assert len(tables) == 40


def test_auth_and_role_isolation(test_client):
    client, _ = test_client
    res = client.post("/api/auth/login", json={"email": "res1@t.org", "password": "Pass@1234"})
    assert res.status_code == 200
    res_token = res.json()["token"]

    # Resident cannot create a society (Super Admin only)
    forbidden = client.post(
        "/api/societies",
        headers={"Authorization": f"Bearer {res_token}"},
        json={"name": "Hack", "code": "HACK", "address": "X", "city": "Y", "state": "TX", "contact_email": "h@t.org"},
    )
    assert forbidden.status_code == 403


def test_pos_duplicate_payment_prevention(test_client):
    client, _ = test_client
    admin_token = client.post("/api/auth/login", json={"email": "admin1@t.org", "password": "Pass@1234"}).json()["token"]
    payload = {"resident_id": 1, "invoice_ids": [1], "amount": 200, "payment_method": "Cash", "idempotency_key": "idem-001"}
    r1 = client.post("/api/pos/collect", headers={"Authorization": f"Bearer {admin_token}"}, json=payload)
    assert r1.status_code == 201
    r2 = client.post("/api/pos/collect", headers={"Authorization": f"Bearer {admin_token}"}, json=payload)
    assert r2.status_code == 409


def test_facility_booking_conflict(test_client):
    client, _ = test_client
    res_token = client.post("/api/auth/login", json={"email": "res1@t.org", "password": "Pass@1234"}).json()["token"]
    b1 = client.post("/api/facilities/bookings", headers={"Authorization": f"Bearer {res_token}"}, json={"facility_id": 1, "booking_date": "2026-12-28", "start_time": "16:00", "end_time": "18:00", "purpose": "Dinner"})
    assert b1.status_code == 201
    b2 = client.post("/api/facilities/bookings", headers={"Authorization": f"Bearer {res_token}"}, json={"facility_id": 1, "booking_date": "2026-12-28", "start_time": "17:00", "end_time": "19:00", "purpose": "Overlap"})
    assert b2.status_code == 409
