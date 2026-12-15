# SocietyHub — Smart Residential Society Management System

**Tagline:** Smarter Society. Better Living.

## Overview
SocietyHub is a full-stack residential society management platform powered by **FastAPI**, **SQLAlchemy 2.x**, **Alembic**, **MySQL 8**, **Pydantic V2**, **Bootstrap 5**, and **Chart.js**, featuring 5 role-based dashboards (`Super Admin`, `Society Admin`, `Resident`, `Security Guard`, `Staff`) and **exactly 40 relational database tables**.

---

## MySQL 8 Setup Instructions

```sql
CREATE DATABASE societyhub_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE societyhub_test_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'societyhub_user'@'localhost' IDENTIFIED BY 'YOUR_SECURE_PASSWORD';
GRANT ALL PRIVILEGES ON societyhub_db.* TO 'societyhub_user'@'localhost';
GRANT ALL PRIVILEGES ON societyhub_test_db.* TO 'societyhub_user'@'localhost';
FLUSH PRIVILEGES;
```

## Installation & Startup Commands

```bash
# 1. Create and activate Python 3.11+ virtual environment
python3 -m venv .venv
source .venv/bin/activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Configure environment
cp .env.example .env
# Edit .env with your MySQL 8 DATABASE_URL and JWT_SECRET

# 4. Run Alembic database migrations (creates all 40 tables)
alembic upgrade head

# 5. Seed safe demo accounts and sample data (idempotent)
python -m app.utils.seed_demo

# 6. Start FastAPI server
uvicorn app.main:app --reload --port 8000
```

## Running Tests (Pytest + TestClient)

```bash
pytest -v
```

---

## Demo Account Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **Super Admin** | `superadmin@societyhub.com` | `Admin@123` |
| **Society Admin** | `societyadmin@societyhub.com` | `Society@123` |
| **Resident** | `resident@societyhub.com` | `Resident@123` |
| **Security Guard** | `guard@societyhub.com` | `Guard@123` |
| **Staff** | `staff@societyhub.com` | `Staff@123` |
