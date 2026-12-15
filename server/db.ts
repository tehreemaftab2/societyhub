import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import bcrypt from 'bcryptjs';

const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.resolve(process.cwd(), 'societyhub.db');

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initializeSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS societies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      total_units INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      module TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER REFERENCES societies(id) ON DELETE SET NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      theme_preference TEXT NOT NULL DEFAULT 'dark',
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_users_society ON users(society_id);

    CREATE TABLE IF NOT EXISTS user_roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, role_id)
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(role_id, permission_id)
    );

    CREATE TABLE IF NOT EXISTS blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      total_floors INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, name)
    );

    CREATE TABLE IF NOT EXISTS streets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      block_id INTEGER REFERENCES blocks(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, name)
    );

    CREATE TABLE IF NOT EXISTS properties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      block_id INTEGER REFERENCES blocks(id) ON DELETE SET NULL,
      street_id INTEGER REFERENCES streets(id) ON DELETE SET NULL,
      property_number TEXT NOT NULL,
      property_type TEXT NOT NULL DEFAULT 'Apartment',
      floor_number INTEGER NOT NULL DEFAULT 1,
      area_sqft REAL NOT NULL DEFAULT 1200,
      bedrooms INTEGER NOT NULL DEFAULT 2,
      status TEXT NOT NULL DEFAULT 'Occupied',
      monthly_dues REAL NOT NULL DEFAULT 150,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, property_number)
    );
    CREATE INDEX IF NOT EXISTS idx_properties_society ON properties(society_id);

    CREATE TABLE IF NOT EXISTS resident_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      resident_code TEXT NOT NULL UNIQUE,
      national_id TEXT,
      emergency_contact TEXT,
      occupation TEXT,
      move_in_date TEXT,
      is_verified INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_residents_society ON resident_profiles(society_id);

    CREATE TABLE IF NOT EXISTS property_ownerships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      ownership_type TEXT NOT NULL DEFAULT 'Owner',
      start_date TEXT NOT NULL,
      end_date TEXT,
      is_primary INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS family_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      age INTEGER,
      phone TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      vehicle_type TEXT NOT NULL,
      make_model TEXT NOT NULL,
      plate_number TEXT NOT NULL,
      color TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, plate_number)
    );

    CREATE TABLE IF NOT EXISTS parking_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      block_id INTEGER REFERENCES blocks(id) ON DELETE SET NULL,
      slot_code TEXT NOT NULL,
      slot_type TEXT NOT NULL DEFAULT 'Covered',
      is_occupied INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, slot_code)
    );

    CREATE TABLE IF NOT EXISTS parking_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      parking_slot_id INTEGER NOT NULL REFERENCES parking_slots(id) ON DELETE CASCADE,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
      allocated_at TEXT NOT NULL DEFAULT (datetime('now')),
      released_at TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS visitor_pre_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      visitor_name TEXT NOT NULL,
      visitor_phone TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expected_date TEXT NOT NULL,
      expected_time TEXT NOT NULL,
      pass_code TEXT NOT NULL UNIQUE,
      vehicle_plate TEXT,
      approval_status TEXT NOT NULL DEFAULT 'Approved',
      status TEXT NOT NULL DEFAULT 'Expected',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_visitor_pre_society ON visitor_pre_registrations(society_id);

    CREATE TABLE IF NOT EXISTS visitor_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      pre_registration_id INTEGER REFERENCES visitor_pre_registrations(id) ON DELETE SET NULL,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      guard_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      exit_guard_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      visitor_name TEXT NOT NULL,
      visitor_phone TEXT NOT NULL,
      purpose TEXT NOT NULL,
      pass_code TEXT,
      entry_time TEXT NOT NULL DEFAULT (datetime('now')),
      exit_time TEXT,
      status TEXT NOT NULL DEFAULT 'Inside',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_visitor_entries_society ON visitor_entries(society_id);

    CREATE TABLE IF NOT EXISTS security_shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      guard_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      gate_name TEXT NOT NULL,
      shift_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Scheduled',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS security_incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      reported_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      location TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'Medium',
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      resolved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaint_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, name)
    );

    CREATE TABLE IF NOT EXISTS staff_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      staff_code TEXT NOT NULL UNIQUE,
      designation TEXT NOT NULL,
      department TEXT NOT NULL,
      shift_type TEXT NOT NULL DEFAULT 'Day',
      joining_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      property_id INTEGER REFERENCES properties(id) ON DELETE SET NULL,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES complaint_categories(id) ON DELETE RESTRICT,
      assigned_staff_id INTEGER REFERENCES staff_profiles(id) ON DELETE SET NULL,
      ticket_number TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      status TEXT NOT NULL DEFAULT 'Open',
      admin_response TEXT,
      resolved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_complaints_society ON complaints(society_id);

    CREATE TABLE IF NOT EXISTS maintenance_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sla_hours INTEGER NOT NULL DEFAULT 24,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, name)
    );

    CREATE TABLE IF NOT EXISTS maintenance_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES maintenance_categories(id) ON DELETE RESTRICT,
      request_number TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      preferred_date TEXT,
      status TEXT NOT NULL DEFAULT 'Pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_maint_society ON maintenance_requests(society_id);

    CREATE TABLE IF NOT EXISTS maintenance_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      maintenance_request_id INTEGER NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE,
      staff_id INTEGER NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
      assigned_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      scheduled_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Assigned',
      completion_notes TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS billing_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      default_amount REAL NOT NULL DEFAULT 0,
      is_recurring INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, name)
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      invoice_number TEXT NOT NULL UNIQUE,
      billing_month TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      total_amount REAL NOT NULL,
      paid_amount REAL NOT NULL DEFAULT 0,
      late_fee REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Unpaid',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_invoices_society ON invoices(society_id);

    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      billing_category_id INTEGER REFERENCES billing_categories(id) ON DELETE SET NULL,
      description TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL,
      line_total REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      collected_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      payment_reference TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_date TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'Completed',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_payments_society ON payments(society_id);

    CREATE TABLE IF NOT EXISTS payment_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      payment_id INTEGER NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      receipt_number TEXT NOT NULL UNIQUE,
      issued_at TEXT NOT NULL DEFAULT (datetime('now')),
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pos_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      cashier_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      transaction_code TEXT NOT NULL UNIQUE,
      idempotency_key TEXT UNIQUE,
      total_amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      invoice_ids_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Settled',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      published_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      target_audience TEXT NOT NULL DEFAULT 'All',
      priority TEXT NOT NULL DEFAULT 'Normal',
      expiry_date TEXT,
      is_published INTEGER NOT NULL DEFAULT 1,
      read_by_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      staff_id INTEGER NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      check_in_time TEXT NOT NULL,
      check_out_time TEXT,
      status TEXT NOT NULL DEFAULT 'Present',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(staff_id, attendance_date)
    );

    CREATE TABLE IF NOT EXISTS facilities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 20,
      hourly_rate REAL NOT NULL DEFAULT 0,
      open_time TEXT NOT NULL DEFAULT '06:00',
      close_time TEXT NOT NULL DEFAULT '22:00',
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(society_id, name)
    );

    CREATE TABLE IF NOT EXISTS facility_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
      resident_id INTEGER NOT NULL REFERENCES resident_profiles(id) ON DELETE CASCADE,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      purpose TEXT NOT NULL,
      total_fee REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Pending',
      reviewed_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_bookings_facility_date ON facility_bookings(facility_id, booking_date);

    CREATE TABLE IF NOT EXISTS society_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      recorded_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      reference_no TEXT,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER REFERENCES societies(id) ON DELETE SET NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL,
      role_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_audit_society ON audit_logs(society_id);

    CREATE TABLE IF NOT EXISTS sop_workflows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
      created_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'In Progress',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workflow_steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workflow_id INTEGER NOT NULL REFERENCES sop_workflows(id) ON DELETE CASCADE,
      step_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      assigned_role TEXT NOT NULL,
      requires_approval INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Pending',
      completed_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      completed_at TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      society_id INTEGER REFERENCES societies(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      target_role TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id);
  `);
}

export function seedDatabase(): void {
  const existingRole = db.prepare('SELECT id FROM roles LIMIT 1').get() as { id: number } | undefined;
  if (existingRole) return;

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Roles
    const roleDefs = [
      ['super_admin', 'Super Admin', 'Platform-wide governance across all residential societies'],
      ['society_admin', 'Society Admin', 'Full operational management for an assigned society'],
      ['resident', 'Resident', 'Homeowner or tenant accessing personal unit, billing, and services'],
      ['security_guard', 'Security Guard', 'Gate management, visitor check-in/out, and incident logging'],
      ['staff', 'Staff', 'Maintenance execution, assigned work orders, and daily attendance'],
    ];
    const insertRole = db.prepare('INSERT INTO roles (name, display_name, description) VALUES (?, ?, ?)');
    for (const r of roleDefs) insertRole.run(...r);

    // 2. Permissions
    const permDefs = [
      ['societies.manage', 'Societies', 'Create, edit, and toggle residential societies'],
      ['users.manage', 'Users', 'Create and manage user accounts'],
      ['roles.manage', 'Roles', 'Configure role permission matrix'],
      ['properties.manage', 'Properties', 'Manage blocks, streets, properties, and ownerships'],
      ['residents.manage', 'Residents', 'Manage resident profiles and family members'],
      ['visitors.verify', 'Visitors', 'Verify visitor passes and record entry/exit'],
      ['visitors.register', 'Visitors', 'Pre-register expected guests and approve entries'],
      ['complaints.manage', 'Complaints', 'Triage, assign, and resolve resident complaints'],
      ['maintenance.manage', 'Maintenance', 'Assign and schedule maintenance work orders'],
      ['maintenance.execute', 'Maintenance', 'Update assigned maintenance task progress'],
      ['billing.manage', 'Billing', 'Generate invoices, POS payments, and receipts'],
      ['facilities.manage', 'Facilities', 'Manage amenities and approve facility bookings'],
      ['parking.manage', 'Parking', 'Manage parking slots and vehicle allocations'],
      ['expenses.manage', 'Expenses', 'Record society expenses and export financial reports'],
      ['notices.manage', 'Notices', 'Publish and manage community announcements'],
      ['analytics.view', 'Analytics', 'View financial and operational analytics reports'],
      ['audit.view', 'Audit', 'Inspect system audit trails and compliance logs'],
      ['workflows.manage', 'Workflows', 'Create and approve SOP workflows'],
    ];
    const insertPerm = db.prepare('INSERT INTO permissions (code, module, description) VALUES (?, ?, ?)');
    for (const p of permDefs) insertPerm.run(...p);

    const allRoles = db.prepare('SELECT id, name FROM roles').all() as Array<{ id: number; name: string }>;
    const allPerms = db.prepare('SELECT id, code FROM permissions').all() as Array<{ id: number; code: string }>;
    const roleMap = Object.fromEntries(allRoles.map((r) => [r.name, r.id]));
    const permMap = Object.fromEntries(allPerms.map((p) => [p.code, p.id]));

    const rolePermAssign: Record<string, string[]> = {
      super_admin: allPerms.map((p) => p.code),
      society_admin: [
        'users.manage', 'properties.manage', 'residents.manage', 'visitors.verify',
        'visitors.register', 'complaints.manage', 'maintenance.manage', 'billing.manage',
        'facilities.manage', 'parking.manage', 'expenses.manage', 'notices.manage',
        'analytics.view', 'audit.view', 'workflows.manage',
      ],
      resident: ['visitors.register'],
      security_guard: ['visitors.verify'],
      staff: ['maintenance.execute'],
    };
    const insertRP = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
    for (const [rName, codes] of Object.entries(rolePermAssign)) {
      for (const code of codes) {
        insertRP.run(roleMap[rName], permMap[code]);
      }
    }

    // 3. Societies
    const insertSociety = db.prepare(`
      INSERT INTO societies (name, code, address, city, state, postal_code, contact_email, contact_phone, total_units, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const s1 = Number(insertSociety.run(
      'Oakridge Heights Residency', 'SOC-OAK-01', '420 Oakridge Boulevard, Jubilee Sector',
      'Austin', 'TX', '78704', 'office@oakridgeheights.org', '+1 (512) 555-0148', 120, 1
    ).lastInsertRowid);
    const s2 = Number(insertSociety.run(
      'Emerald Enclave Towers', 'SOC-EMR-02', '88 Emerald Park Way, Northridge',
      'Seattle', 'WA', '98101', 'admin@emeraldenclave.org', '+1 (206) 555-0192', 84, 1
    ).lastInsertRowid);

    // 4. Users (Demo Accounts + Additional Records)
    const insertUser = db.prepare(`
      INSERT INTO users (society_id, full_name, email, phone, password_hash, avatar_url, is_active, theme_preference)
      VALUES (?, ?, ?, ?, ?, ?, 1, 'dark')
    `);
    const insertUR = db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)');

    const hashSuper = bcrypt.hashSync('Admin@123', 10);
    const hashSoc = bcrypt.hashSync('Society@123', 10);
    const hashRes = bcrypt.hashSync('Resident@123', 10);
    const hashGuard = bcrypt.hashSync('Guard@123', 10);
    const hashStaff = bcrypt.hashSync('Staff@123', 10);

    const uSuper = Number(insertUser.run(null, 'Aarav Mehta', 'superadmin@societyhub.com', '+1 (512) 555-0100', hashSuper, '/src/assets/images/avatar_super_admin_1797363392738.jpg').lastInsertRowid);
    insertUR.run(uSuper, roleMap['super_admin']);

    const uSocAdmin = Number(insertUser.run(s1, 'Elena Vance', 'societyadmin@societyhub.com', '+1 (512) 555-0112', hashSoc, '/src/assets/images/avatar_society_admin_1797363392692.jpg').lastInsertRowid);
    insertUR.run(uSocAdmin, roleMap['society_admin']);

    const uResident = Number(insertUser.run(s1, 'Maya Lin', 'resident@societyhub.com', '+1 (512) 555-0134', hashRes, '/src/assets/images/avatar_resident_user_1797363395868.jpg').lastInsertRowid);
    insertUR.run(uResident, roleMap['resident']);

    const uResident2 = Number(insertUser.run(s1, 'Daniel Brooks', 'resident2@societyhub.com', '+1 (512) 555-0155', hashRes, null).lastInsertRowid);
    insertUR.run(uResident2, roleMap['resident']);

    const uGuard = Number(insertUser.run(s1, 'Marcus Thorne', 'guard@societyhub.com', '+1 (512) 555-0177', hashGuard, null).lastInsertRowid);
    insertUR.run(uGuard, roleMap['security_guard']);

    const uStaff = Number(insertUser.run(s1, 'Carlos Rivera', 'staff@societyhub.com', '+1 (512) 555-0188', hashStaff, null).lastInsertRowid);
    insertUR.run(uStaff, roleMap['staff']);

    const uSocAdmin2 = Number(insertUser.run(s2, 'Sophia Grant', 'admin.emerald@societyhub.com', '+1 (206) 555-0111', hashSoc, null).lastInsertRowid);
    insertUR.run(uSocAdmin2, roleMap['society_admin']);

    // 5. Blocks, Streets & Properties
    const insertBlock = db.prepare('INSERT INTO blocks (society_id, name, description, total_floors) VALUES (?, ?, ?, ?)');
    const bA = Number(insertBlock.run(s1, 'Tower A', 'North Courtyard Tower', 12).lastInsertRowid);
    const bB = Number(insertBlock.run(s1, 'Tower B', 'Garden Terrace Wing', 10).lastInsertRowid);
    const bE = Number(insertBlock.run(s2, 'Emerald Wing', 'Main Residential Tower', 14).lastInsertRowid);

    const insertStreet = db.prepare('INSERT INTO streets (society_id, block_id, name) VALUES (?, ?, ?)');
    const st1 = Number(insertStreet.run(s1, bA, 'Cedar Avenue').lastInsertRowid);
    const st2 = Number(insertStreet.run(s1, bB, 'Maple Promenade').lastInsertRowid);
    const st3 = Number(insertStreet.run(s2, bE, 'Emerald Way').lastInsertRowid);

    const insertProp = db.prepare(`
      INSERT INTO properties (society_id, block_id, street_id, property_number, property_type, floor_number, area_sqft, bedrooms, status, monthly_dues)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const p101 = Number(insertProp.run(s1, bA, st1, 'A-402', 'Apartment', 4, 1450, 3, 'Occupied', 220).lastInsertRowid);
    const p102 = Number(insertProp.run(s1, bA, st1, 'A-405', 'Apartment', 4, 1280, 2, 'Occupied', 185).lastInsertRowid);
    const p201 = Number(insertProp.run(s1, bB, st2, 'B-108', 'Garden Villa', 1, 2100, 4, 'Vacant', 310).lastInsertRowid);
    const p301 = Number(insertProp.run(s2, bE, st3, 'E-901', 'Penthouse', 9, 2400, 3, 'Occupied', 350).lastInsertRowid);

    // 6. Resident Profiles, Ownerships & Family Members
    const insertResProf = db.prepare(`
      INSERT INTO resident_profiles (user_id, society_id, resident_code, national_id, emergency_contact, occupation, move_in_date, is_verified, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'Active')
    `);
    const rp1 = Number(insertResProf.run(uResident, s1, 'RES-OAK-101', 'ID-884120', '+1 (512) 555-9910', 'Architectural Designer', '2024-03-15').lastInsertRowid);
    const rp2 = Number(insertResProf.run(uResident2, s1, 'RES-OAK-102', 'ID-774310', '+1 (512) 555-9921', 'Software Director', '2024-07-01').lastInsertRowid);

    const insertOwn = db.prepare(`
      INSERT INTO property_ownerships (society_id, property_id, resident_id, ownership_type, start_date, is_primary)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    insertOwn.run(s1, p101, rp1, 'Owner', '2024-03-15');
    insertOwn.run(s1, p102, rp2, 'Tenant', '2024-07-01');

    const insertFam = db.prepare(`
      INSERT INTO family_members (society_id, resident_id, full_name, relationship, age, phone)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertFam.run(s1, rp1, 'Liam Lin', 'Spouse', 34, '+1 (512) 555-0135');
    insertFam.run(s1, rp1, 'Chloe Lin', 'Daughter', 8, null);

    // 7. Vehicles, Parking Slots & Allocations
    const insertVeh = db.prepare(`
      INSERT INTO vehicles (society_id, resident_id, vehicle_type, make_model, plate_number, color)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const v1 = Number(insertVeh.run(s1, rp1, 'Sedan', 'Polestar 2', 'TX-OAK-402', 'Midnight').lastInsertRowid);
    const v2 = Number(insertVeh.run(s1, rp2, 'SUV', 'Volvo XC60', 'TX-OAK-405', 'Silver').lastInsertRowid);

    const insertSlot = db.prepare(`
      INSERT INTO parking_slots (society_id, block_id, slot_code, slot_type, is_occupied)
      VALUES (?, ?, ?, ?, ?)
    `);
    const ps1 = Number(insertSlot.run(s1, bA, 'P-A12', 'EV Covered', 1).lastInsertRowid);
    const ps2 = Number(insertSlot.run(s1, bA, 'P-A14', 'Covered', 1).lastInsertRowid);
    insertSlot.run(s1, bB, 'P-B03', 'Open Visitor', 0);

    const insertAlloc = db.prepare(`
      INSERT INTO parking_allocations (society_id, parking_slot_id, property_id, vehicle_id, status)
      VALUES (?, ?, ?, ?, 'Active')
    `);
    insertAlloc.run(s1, ps1, p101, v1);
    insertAlloc.run(s1, ps2, p102, v2);

    // 8. Visitors & Security
    const todayStr = new Date().toISOString().slice(0, 10);
    const insertPreVis = db.prepare(`
      INSERT INTO visitor_pre_registrations (society_id, property_id, resident_id, visitor_name, visitor_phone, purpose, expected_date, expected_time, pass_code, vehicle_plate, approval_status, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const vp1 = Number(insertPreVis.run(s1, p101, rp1, 'Hannah Sterling', '+1 (512) 555-0411', 'Family Visit', todayStr, '14:30', 'SH-8492', 'TX-882K', 'Approved', 'Expected').lastInsertRowid);
    const vp2 = Number(insertPreVis.run(s1, p102, rp2, 'Apex Plumbing Co.', '+1 (512) 555-0622', 'Appliance Service', todayStr, '11:00', 'SH-3910', 'TX-VAN-9', 'Approved', 'Checked In').lastInsertRowid);

    const insertVisEntry = db.prepare(`
      INSERT INTO visitor_entries (society_id, pre_registration_id, property_id, guard_id, visitor_name, visitor_phone, purpose, pass_code, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertVisEntry.run(s1, vp2, p102, uGuard, 'Apex Plumbing Co.', '+1 (512) 555-0622', 'Appliance Service', 'SH-3910', 'Inside', 'ID verified at North Gate');

    const insertShift = db.prepare(`
      INSERT INTO security_shifts (society_id, guard_id, gate_name, shift_date, start_time, end_time, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertShift.run(s1, uGuard, 'Main North Gate', todayStr, '08:00', '16:00', 'Active', 'Barrier sensor calibrated');

    const insertIncident = db.prepare(`
      INSERT INTO security_incidents (society_id, reported_by_id, title, location, severity, description, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertIncident.run(s1, uGuard, 'Unattended Delivery Pallet', 'Tower B Service Dock', 'Low', 'Courier left crate outside dock; relocated to parcel room.', 'Resolved');

    // 9. Staff, Complaints & Maintenance
    const insertStaff = db.prepare(`
      INSERT INTO staff_profiles (user_id, society_id, staff_code, designation, department, shift_type, joining_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')
    `);
    const stf1 = Number(insertStaff.run(uStaff, s1, 'STF-OAK-07', 'Senior MEP Technician', 'Engineering', 'Day', '2023-09-01').lastInsertRowid);

    const insertAtt = db.prepare(`
      INSERT INTO staff_attendance (society_id, staff_id, attendance_date, check_in_time, status, notes)
      VALUES (?, ?, ?, ?, 'Present', ?)
    `);
    insertAtt.run(s1, stf1, todayStr, '08:45', 'On duty for Tower A HVAC check');

    const insertCompCat = db.prepare('INSERT INTO complaint_categories (society_id, name, description) VALUES (?, ?, ?)');
    const cc1 = Number(insertCompCat.run(s1, 'Plumbing & Water', 'Pipe leaks, pressure issues, drainage').lastInsertRowid);
    const cc2 = Number(insertCompCat.run(s1, 'Electrical & Lighting', 'Corridor lights, backup power, panel faults').lastInsertRowid);
    insertCompCat.run(s1, 'Noise & Community', 'Quiet hours and common area etiquette');

    const insertComp = db.prepare(`
      INSERT INTO complaints (society_id, property_id, resident_id, category_id, assigned_staff_id, ticket_number, title, description, priority, status, admin_response)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertComp.run(s1, p101, rp1, cc2, stf1, 'CMP-2026-001', 'Corridor Fixture Flickering', 'Hallway sconce outside A-402 flickers intermittently at night.', 'Medium', 'In Progress', 'Technician dispatched for ballast replacement.');
    insertComp.run(s1, p102, rp2, cc1, null, 'CMP-2026-002', 'Low Hot Water Pressure', 'Morning hot water pressure drops between 7 AM and 8 AM.', 'High', 'Open', null);

    const insertMaintCat = db.prepare('INSERT INTO maintenance_categories (society_id, name, sla_hours) VALUES (?, ?, ?)');
    const mc1 = Number(insertMaintCat.run(s1, 'HVAC & Ventilation', 12).lastInsertRowid);
    const mc2 = Number(insertMaintCat.run(s1, 'Elevator & Mechanical', 4).lastInsertRowid);

    const insertMaintReq = db.prepare(`
      INSERT INTO maintenance_requests (society_id, property_id, resident_id, category_id, request_number, title, description, priority, preferred_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const mr1 = Number(insertMaintReq.run(s1, p101, rp1, mc1, 'MNT-2026-014', 'AC Filter & Thermostat Calibration', 'Annual seasonal HVAC inspection and filter swap for A-402.', 'Medium', todayStr, 'In Progress').lastInsertRowid);

    const insertMaintAssign = db.prepare(`
      INSERT INTO maintenance_assignments (society_id, maintenance_request_id, staff_id, assigned_by_id, scheduled_date, status, completion_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertMaintAssign.run(s1, mr1, stf1, uSocAdmin, todayStr, 'In Progress', 'Replacing MERV-13 filter cartridges');

    // 10. Billing, Invoices, Payments, Receipts, POS
    const insertBillCat = db.prepare('INSERT INTO billing_categories (society_id, name, default_amount, is_recurring) VALUES (?, ?, ?, ?)');
    const bc1 = Number(insertBillCat.run(s1, 'Monthly Maintenance', 180, 1).lastInsertRowid);
    const bc2 = Number(insertBillCat.run(s1, 'Water & Common Utilities', 40, 1).lastInsertRowid);
    insertBillCat.run(s1, 'Clubhouse Event Fee', 75, 0);

    const insertInv = db.prepare(`
      INSERT INTO invoices (society_id, property_id, resident_id, invoice_number, billing_month, issue_date, due_date, total_amount, paid_amount, late_fee, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const inv1 = Number(insertInv.run(s1, p101, rp1, 'INV-OAK-202611-001', '2026-11', '2026-11-01', '2026-11-15', 220, 220, 0, 'Paid', 'November monthly dues').lastInsertRowid);
    const inv2 = Number(insertInv.run(s1, p101, rp1, 'INV-OAK-202612-001', '2026-12', '2026-12-01', '2026-12-20', 220, 0, 0, 'Unpaid', 'December monthly dues').lastInsertRowid);
    const inv3 = Number(insertInv.run(s1, p102, rp2, 'INV-OAK-202612-002', '2026-12', '2026-12-01', '2026-12-20', 185, 85, 0, 'Partially Paid', 'December monthly dues - partial installment received').lastInsertRowid);

    const insertInvItem = db.prepare('INSERT INTO invoice_items (invoice_id, billing_category_id, description, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?, ?)');
    insertInvItem.run(inv1, bc1, 'Monthly Society Maintenance', 1, 180, 180);
    insertInvItem.run(inv1, bc2, 'Water & Common Utilities', 1, 40, 40);
    insertInvItem.run(inv2, bc1, 'Monthly Society Maintenance', 1, 180, 180);
    insertInvItem.run(inv2, bc2, 'Water & Common Utilities', 1, 40, 40);
    insertInvItem.run(inv3, bc1, 'Monthly Society Maintenance', 1, 185, 185);

    const insertPay = db.prepare(`
      INSERT INTO payments (society_id, invoice_id, resident_id, collected_by_id, payment_reference, amount, payment_method, payment_date, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Completed', ?)
    `);
    const pay1 = Number(insertPay.run(s1, inv1, rp1, uSocAdmin, 'PAY-202611-8801', 220, 'Bank Transfer (Verified)', '2026-11-10T10:15:00Z', 'Verified NEFT reference #99102').lastInsertRowid);
    const pay2 = Number(insertPay.run(s1, inv3, rp2, uSocAdmin, 'PAY-202612-8802', 85, 'Cash', '2026-12-05T14:20:00Z', 'POS counter partial payment').lastInsertRowid);

    const insertRec = db.prepare(`
      INSERT INTO payment_receipts (society_id, payment_id, invoice_id, resident_id, receipt_number, issued_at, amount, payment_method)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertRec.run(s1, pay1, inv1, rp1, 'RCP-OAK-2026-0001', '2026-11-10T10:15:00Z', 220, 'Bank Transfer (Verified)');
    insertRec.run(s1, pay2, inv3, rp2, 'RCP-OAK-2026-0002', '2026-12-05T14:20:00Z', 85, 'Cash');

    const insertPos = db.prepare(`
      INSERT INTO pos_transactions (society_id, cashier_id, resident_id, transaction_code, idempotency_key, total_amount, payment_method, invoice_ids_json, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Settled')
    `);
    insertPos.run(s1, uSocAdmin, rp2, 'POS-20261205-001', 'seed-pos-001', 85, 'Cash', JSON.stringify([inv3]));

    // 11. Notices, Facilities, Bookings, Expenses
    const insertNotice = db.prepare(`
      INSERT INTO notices (society_id, published_by_id, title, content, target_audience, priority, expiry_date, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertNotice.run(s1, uSocAdmin, 'Annual Fire Safety & Hydrant Drill', 'Scheduled safety inspection across Tower A and Tower B this Saturday at 10:00 AM. Elevator testing will take 20 minutes.', 'All', 'High', '2026-12-30');
    insertNotice.run(s1, uSocAdmin, 'Winter Clubhouse Acoustic Evening', 'Residents are invited to the Skyline Clubhouse Lounge on Dec 22 from 6:30 PM onwards.', 'Residents', 'Normal', '2026-12-23');

    const insertFac = db.prepare(`
      INSERT INTO facilities (society_id, name, description, capacity, hourly_rate, open_time, close_time, is_available)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const fac1 = Number(insertFac.run(s1, 'Skyline Clubhouse Lounge', 'Private glass-walled event lounge with catering counter and AV setup', 45, 50, '08:00', '22:00').lastInsertRowid);
    const fac2 = Number(insertFac.run(s1, 'Rooftop Tennis Court', 'Floodlit synthetic court for resident matches', 4, 15, '06:00', '21:00').lastInsertRowid);

    const insertBook = db.prepare(`
      INSERT INTO facility_bookings (society_id, facility_id, resident_id, booking_date, start_time, end_time, purpose, total_fee, status, reviewed_by_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertBook.run(s1, fac1, rp1, '2026-12-24', '18:00', '21:00', 'Family Holiday Dinner', 150, 'Approved', uSocAdmin);
    insertBook.run(s1, fac2, rp2, '2026-12-18', '07:00', '08:00', 'Morning Singles Match', 15, 'Pending', null);

    const insertExp = db.prepare(`
      INSERT INTO society_expenses (society_id, recorded_by_id, category, title, amount, expense_date, reference_no, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertExp.run(s1, uSocAdmin, 'Utilities', 'Common Area Solar & Grid Electricity', 1420, '2026-12-03', 'EXP-DEC-101', 'Corridors, elevators, and courtyard lighting');
    insertExp.run(s1, uSocAdmin, 'Landscaping', 'Courtyard Palm & Turf Maintenance', 480, '2026-12-08', 'EXP-DEC-102', 'Monthly horticulture service');
    insertExp.run(s1, uSocAdmin, 'Security', 'Gate Barrier Optical Sensor Upgrade', 650, '2026-11-22', 'EXP-NOV-094', 'North gate RFID & optical module');

    // 12. SOP Workflows, Steps, Audit Logs, Notifications
    const insertWF = db.prepare(`
      INSERT INTO sop_workflows (society_id, created_by_id, title, category, description, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const wf1 = Number(insertWF.run(s1, uSocAdmin, 'Q4 Elevator Safety Certification', 'Compliance', 'Annual statutory safety audit and vendor certification sign-off.', 'In Progress').lastInsertRowid);

    const insertStep = db.prepare(`
      INSERT INTO workflow_steps (workflow_id, step_order, title, assigned_role, requires_approval, status, completed_by_id, completed_at, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertStep.run(wf1, 1, 'Schedule Certified Inspector', 'society_admin', 1, 'Completed', uSocAdmin, '2026-12-02T09:00:00Z', 'Booked Otis Regional Inspection');
    insertStep.run(wf1, 2, 'Complete Machine Room Pre-Check', 'staff', 1, 'In Progress', null, null, 'Testing emergency brakes and intercom');
    insertStep.run(wf1, 3, 'Archive Compliance Certificate', 'society_admin', 1, 'Pending', null, null, null);

    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (society_id, user_id, user_name, role_name, action, entity_type, entity_id, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertAudit.run(null, uSuper, 'Aarav Mehta', 'super_admin', 'CREATE_SOCIETY', 'societies', String(s1), 'Provisioned Oakridge Heights Residency');
    insertAudit.run(s1, uSocAdmin, 'Elena Vance', 'society_admin', 'GENERATE_INVOICES', 'invoices', String(inv2), 'Issued December 2026 maintenance billing cycle');
    insertAudit.run(s1, uSocAdmin, 'Elena Vance', 'society_admin', 'POS_PAYMENT', 'payments', String(pay2), 'Collected $85.00 Cash for INV-OAK-202612-002');

    const insertNotif = db.prepare(`
      INSERT INTO notifications (society_id, user_id, target_role, type, title, message, is_read)
      VALUES (?, ?, ?, ?, ?, ?, 0)
    `);
    insertNotif.run(s1, uResident, 'resident', 'invoice', 'New December Invoice Issued', 'Invoice INV-OAK-202612-001 for $220.00 is due on 2026-12-20.');
    insertNotif.run(s1, uSocAdmin, 'society_admin', 'booking', 'New Facility Booking Request', 'Daniel Brooks requested Rooftop Tennis Court for 2026-12-18.');
    insertNotif.run(s1, uGuard, 'security_guard', 'visitor', 'Expected Visitor Today', 'Hannah Sterling (Pass SH-8492) expected at 14:30 for Unit A-402.');
    insertNotif.run(s1, uStaff, 'staff', 'maintenance', 'Maintenance Assignment Active', 'Assigned MNT-2026-014: AC Filter & Thermostat Calibration at Unit A-402.');
    insertNotif.run(null, uSuper, 'super_admin', 'system', 'Society Onboarding Complete', 'Emerald Enclave Towers is active with 84 residential units.');

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getTableCount(): number {
  const row = db.prepare(
    "SELECT COUNT(*) as cnt FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
  ).get() as { cnt: number };
  return row.cnt;
}
