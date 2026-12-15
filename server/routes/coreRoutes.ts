import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db, getTableCount } from '../db.ts';
import {
  requireAuth,
  requireRoles,
  signAuthToken,
  revokeToken,
  loadAuthUserById,
  logAudit,
  createNotification,
} from '../auth.ts';
import type { AuthedRequest } from '../auth.ts';

export const coreRouter = Router();

// Public health & summary stats
coreRouter.get('/public/overview', (_req, res) => {
  const societies = db.prepare('SELECT COUNT(*) as c FROM societies WHERE is_active = 1').get() as { c: number };
  const properties = db.prepare('SELECT COUNT(*) as c FROM properties').get() as { c: number };
  const residents = db.prepare('SELECT COUNT(*) as c FROM resident_profiles').get() as { c: number };
  const visitors = db.prepare('SELECT COUNT(*) as c FROM visitor_entries').get() as { c: number };
  res.json({
    live_counts: {
      societies: societies.c,
      properties: properties.c,
      residents: residents.c,
      visitors_logged: visitors.c,
      database_tables: getTableCount(),
    },
  });
});

// Public landing contact form (persisted in notifications + audit_logs to preserve exact 40 tables)
coreRouter.post('/public/contact', (req, res) => {
  const { name, email, phone, society_name, message } = req.body ?? {};
  if (!name || !email || !message || typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string') {
    res.status(400).json({ error: 'Name, valid email, and message are required.' });
    return;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  createNotification(
    null,
    null,
    'super_admin',
    'contact_inquiry',
    `New Inquiry from ${name.trim()}`,
    `Email: ${email.trim()} | Phone: ${phone || 'N/A'} | Society: ${society_name || 'N/A'} — ${message.trim()}`
  );
  logAudit(null, 'PUBLIC_CONTACT', 'notifications', null, `Landing contact inquiry from ${email.trim()}`, null);
  res.status(201).json({ message: 'Thank you! Your inquiry has been received by the SocietyHub team.' });
});

// Public resident registration (strictly forces 'resident' role, never privileged roles)
coreRouter.post('/auth/register', (req, res) => {
  const { full_name, email, phone, password, society_id } = req.body ?? {};
  if (!full_name || !email || !phone || !password || !society_id) {
    res.status(400).json({ error: 'Full name, email, phone, password, and society selection are required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  const society = db.prepare('SELECT id, name, is_active FROM societies WHERE id = ?').get(Number(society_id)) as
    | { id: number; name: string; is_active: number }
    | undefined;
  if (!society || !society.is_active) {
    res.status(400).json({ error: 'Selected society is invalid or inactive.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(String(email).trim());
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const residentRole = db.prepare("SELECT id FROM roles WHERE name = 'resident'").get() as { id: number };
  const hash = bcrypt.hashSync(password, 10);

  db.exec('BEGIN TRANSACTION;');
  try {
    const userRes = db.prepare(`
      INSERT INTO users (society_id, full_name, email, phone, password_hash, is_active, theme_preference)
      VALUES (?, ?, ?, ?, ?, 1, 'dark')
    `).run(society.id, String(full_name).trim(), String(email).trim().toLowerCase(), String(phone).trim(), hash);
    const userId = Number(userRes.lastInsertRowid);
    db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)').run(userId, residentRole.id);
    const resCode = `RES-${society.id}-${String(userId).padStart(4, '0')}`;
    db.prepare(`
      INSERT INTO resident_profiles (user_id, society_id, resident_code, is_verified, status)
      VALUES (?, ?, ?, 0, 'Pending Verification')
    `).run(userId, society.id, resCode);
    db.exec('COMMIT;');

    const user = loadAuthUserById(userId)!;
    const token = signAuthToken(user);
    logAudit(user, 'RESIDENT_REGISTER', 'users', userId, `Public resident registration for ${society.name}`, society.id);
    createNotification(society.id, null, 'society_admin', 'resident', 'New Resident Registered', `${user.full_name} registered and awaits property assignment.`);
    res.status(201).json({ token, user });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

// Login
coreRouter.post('/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const row = db.prepare(`
    SELECT u.id, u.password_hash, u.is_active, u.theme_preference, u.avatar_url, u.society_id,
           s.name AS society_name, s.is_active AS society_active
    FROM users u
    LEFT JOIN societies s ON s.id = u.society_id
    WHERE lower(u.email) = lower(?)
    LIMIT 1
  `).get(String(email).trim()) as {
    id: number;
    password_hash: string;
    is_active: number;
    theme_preference: string;
    avatar_url: string | null;
    society_id: number | null;
    society_name: string | null;
    society_active: number | null;
  } | undefined;

  if (!row || !bcrypt.compareSync(String(password), row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!row.is_active) {
    res.status(403).json({ error: 'This user account has been deactivated.' });
    return;
  }
  if (row.society_id !== null && row.society_active === 0) {
    res.status(403).json({ error: 'Your assigned society is currently inactive.' });
    return;
  }

  db.prepare("UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(row.id);
  const authUser = loadAuthUserById(row.id)!;
  const token = signAuthToken(authUser);
  logAudit(authUser, 'LOGIN', 'users', authUser.id, `Logged into ${authUser.role} portal`);

  res.json({
    token,
    user: {
      ...authUser,
      avatar_url: row.avatar_url,
      theme_preference: row.theme_preference,
      society_name: row.society_name,
    },
  });
});

// Logout
coreRouter.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.token) revokeToken(req.token);
  logAudit(req.user!, 'LOGOUT', 'users', req.user!.id, 'User signed out');
  res.json({ message: 'Signed out successfully' });
});

// Current profile
coreRouter.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const details = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.phone, u.avatar_url, u.theme_preference, u.society_id, u.last_login_at,
           s.name AS society_name, s.code AS society_code
    FROM users u
    LEFT JOIN societies s ON s.id = u.society_id
    WHERE u.id = ?
  `).get(req.user!.id) as Record<string, unknown>;
  res.json({
    ...req.user,
    ...details,
  });
});

coreRouter.patch('/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const { full_name, phone, theme_preference, current_password, new_password } = req.body ?? {};
  const userRow = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string };

  if (new_password) {
    if (!current_password || !bcrypt.compareSync(String(current_password), userRow.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (String(new_password).length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const newHash = bcrypt.hashSync(String(new_password), 10);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(newHash, req.user!.id);
  }
  if (full_name || phone || theme_preference) {
    db.prepare(`
      UPDATE users
      SET full_name = COALESCE(?, full_name),
          phone = COALESCE(?, phone),
          theme_preference = COALESCE(?, theme_preference),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(full_name || null, phone || null, theme_preference || null, req.user!.id);
  }
  logAudit(req.user!, 'UPDATE_PROFILE', 'users', req.user!.id, 'Updated profile or theme preference');
  res.json({ message: 'Profile updated successfully' });
});

// Public society list for registration dropdown
coreRouter.get('/public/societies', (_req, res) => {
  const rows = db.prepare('SELECT id, name, city, state FROM societies WHERE is_active = 1 ORDER BY name').all();
  res.json(rows);
});

// ========================
// SOCIETIES (Super Admin)
// ========================
coreRouter.get('/societies', requireAuth, requireRoles('super_admin', 'society_admin'), (req: AuthedRequest, res) => {
  if (req.user!.role === 'super_admin') {
    const rows = db.prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM properties p WHERE p.society_id = s.id) AS property_count,
        (SELECT COUNT(*) FROM resident_profiles rp WHERE rp.society_id = s.id) AS resident_count,
        (SELECT full_name FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE u.society_id = s.id AND r.name = 'society_admin' LIMIT 1) AS admin_name
      FROM societies s
      ORDER BY s.id DESC
    `).all();
    res.json(rows);
    return;
  }
  const rows = db.prepare('SELECT * FROM societies WHERE id = ?').all(req.user!.society_id);
  res.json(rows);
});

coreRouter.post('/societies', requireAuth, requireRoles('super_admin'), (req: AuthedRequest, res) => {
  const { name, code, address, city, state, postal_code, contact_email, contact_phone, total_units } = req.body ?? {};
  if (!name || !code || !address || !city || !state || !contact_email) {
    res.status(400).json({ error: 'Society name, code, address, city, state, and contact email are required.' });
    return;
  }
  const dup = db.prepare('SELECT id FROM societies WHERE code = ?').get(String(code).trim());
  if (dup) {
    res.status(409).json({ error: 'Society code already exists.' });
    return;
  }
  const result = db.prepare(`
    INSERT INTO societies (name, code, address, city, state, postal_code, contact_email, contact_phone, total_units, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(name.trim(), code.trim().toUpperCase(), address.trim(), city.trim(), state.trim(), postal_code || '00000', contact_email.trim(), contact_phone || '', Number(total_units || 0));

  const newId = Number(result.lastInsertRowid);
  logAudit(req.user!, 'CREATE_SOCIETY', 'societies', newId, `Created society ${name.trim()}`, null);
  res.status(201).json({ id: newId, message: 'Society created successfully' });
});

coreRouter.put('/societies/:id', requireAuth, requireRoles('super_admin', 'society_admin'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (req.user!.role === 'society_admin' && req.user!.society_id !== id) {
    res.status(403).json({ error: 'Cannot edit another society' });
    return;
  }
  const { name, address, city, state, postal_code, contact_email, contact_phone, total_units, is_active } = req.body ?? {};
  db.prepare(`
    UPDATE societies
    SET name = COALESCE(?, name),
        address = COALESCE(?, address),
        city = COALESCE(?, city),
        state = COALESCE(?, state),
        postal_code = COALESCE(?, postal_code),
        contact_email = COALESCE(?, contact_email),
        contact_phone = COALESCE(?, contact_phone),
        total_units = COALESCE(?, total_units),
        is_active = COALESCE(?, is_active),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name ?? null, address ?? null, city ?? null, state ?? null, postal_code ?? null,
    contact_email ?? null, contact_phone ?? null, total_units !== undefined ? Number(total_units) : null,
    is_active !== undefined ? (is_active ? 1 : 0) : null, id
  );
  logAudit(req.user!, 'UPDATE_SOCIETY', 'societies', id, `Updated society #${id}`, id);
  res.json({ message: 'Society updated' });
});

// ========================
// USERS & ROLES
// ========================
coreRouter.get('/users', requireAuth, requireRoles('super_admin', 'society_admin'), (req: AuthedRequest, res) => {
  const isSuper = req.user!.role === 'super_admin';
  const rows = db.prepare(`
    SELECT u.id, u.society_id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
           r.name AS role, r.display_name AS role_display, s.name AS society_name
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    JOIN roles r ON r.id = ur.role_id
    LEFT JOIN societies s ON s.id = u.society_id
    ${isSuper ? '' : 'WHERE u.society_id = ?'}
    ORDER BY u.id DESC
  `).all(...(isSuper ? [] : [req.user!.society_id]));
  res.json(rows);
});

coreRouter.post('/users', requireAuth, requireRoles('super_admin', 'society_admin'), (req: AuthedRequest, res) => {
  const { full_name, email, phone, password, role_name, society_id, designation, department } = req.body ?? {};
  if (!full_name || !email || !phone || !password || !role_name) {
    res.status(400).json({ error: 'All user fields and role are required.' });
    return;
  }
  if (req.user!.role === 'society_admin' && !['resident', 'security_guard', 'staff'].includes(role_name)) {
    res.status(403).json({ error: 'Society Admin can only create Resident, Security Guard, or Staff accounts.' });
    return;
  }
  const targetSocietyId = req.user!.role === 'super_admin'
    ? (role_name === 'super_admin' ? null : Number(society_id))
    : req.user!.society_id;

  if (role_name !== 'super_admin' && !targetSocietyId) {
    res.status(400).json({ error: 'Society ID is required for this role.' });
    return;
  }
  const dup = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(String(email).trim());
  if (dup) {
    res.status(409).json({ error: 'Email already exists.' });
    return;
  }
  const roleRow = db.prepare('SELECT id FROM roles WHERE name = ?').get(role_name) as { id: number } | undefined;
  if (!roleRow) {
    res.status(400).json({ error: 'Invalid role.' });
    return;
  }
  const hash = bcrypt.hashSync(String(password), 10);
  db.exec('BEGIN TRANSACTION;');
  try {
    const uRes = db.prepare(`
      INSERT INTO users (society_id, full_name, email, phone, password_hash, is_active, theme_preference)
      VALUES (?, ?, ?, ?, ?, 1, 'dark')
    `).run(targetSocietyId, String(full_name).trim(), String(email).trim().toLowerCase(), String(phone).trim(), hash);
    const uid = Number(uRes.lastInsertRowid);
    db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)').run(uid, roleRow.id);

    if (role_name === 'resident') {
      db.prepare(`
        INSERT INTO resident_profiles (user_id, society_id, resident_code, is_verified, status)
        VALUES (?, ?, ?, 1, 'Active')
      `).run(uid, targetSocietyId, `RES-${targetSocietyId}-${String(uid).padStart(4, '0')}`);
    } else if (role_name === 'staff') {
      db.prepare(`
        INSERT INTO staff_profiles (user_id, society_id, staff_code, designation, department, shift_type, joining_date, status)
        VALUES (?, ?, ?, ?, ?, 'Day', date('now'), 'Active')
      `).run(uid, targetSocietyId, `STF-${targetSocietyId}-${String(uid).padStart(3, '0')}`, designation || 'Maintenance Technician', department || 'Operations');
    }
    db.exec('COMMIT;');
    logAudit(req.user!, 'CREATE_USER', 'users', uid, `Created ${role_name} account (${email})`, targetSocietyId);
    res.status(201).json({ id: uid, message: 'User created successfully' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

coreRouter.patch('/users/:id/toggle', requireAuth, requireRoles('super_admin', 'society_admin'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const target = db.prepare('SELECT id, society_id, is_active FROM users WHERE id = ?').get(id) as
    | { id: number; society_id: number | null; is_active: number }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (req.user!.role === 'society_admin' && target.society_id !== req.user!.society_id) {
    res.status(403).json({ error: 'Cross-society access denied' });
    return;
  }
  const nextActive = target.is_active ? 0 : 1;
  db.prepare("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?").run(nextActive, id);
  logAudit(req.user!, nextActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER', 'users', id, `User #${id} status changed`);
  res.json({ is_active: nextActive });
});

coreRouter.get('/roles-permissions', requireAuth, requireRoles('super_admin'), (_req, res) => {
  const roles = db.prepare('SELECT * FROM roles ORDER BY id').all() as Array<{ id: number; name: string; display_name: string; description: string }>;
  const permissions = db.prepare('SELECT * FROM permissions ORDER BY module, code').all() as Array<{ id: number; code: string; module: string; description: string }>;
  const links = db.prepare('SELECT role_id, permission_id FROM role_permissions').all() as Array<{ role_id: number; permission_id: number }>;
  res.json({ roles, permissions, links });
});

coreRouter.post('/roles-permissions/toggle', requireAuth, requireRoles('super_admin'), (req: AuthedRequest, res) => {
  const { role_id, permission_id } = req.body ?? {};
  const existing = db.prepare('SELECT id FROM role_permissions WHERE role_id = ? AND permission_id = ?').get(Number(role_id), Number(permission_id)) as { id: number } | undefined;
  if (existing) {
    db.prepare('DELETE FROM role_permissions WHERE id = ?').run(existing.id);
    logAudit(req.user!, 'REVOKE_PERMISSION', 'role_permissions', existing.id, `Revoked permission ${permission_id} from role ${role_id}`);
    res.json({ assigned: false });
  } else {
    db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)').run(Number(role_id), Number(permission_id));
    logAudit(req.user!, 'GRANT_PERMISSION', 'role_permissions', null, `Granted permission ${permission_id} to role ${role_id}`);
    res.json({ assigned: true });
  }
});

// ========================
// BLOCKS, STREETS, PROPERTIES
// ========================
coreRouter.get('/blocks', requireAuth, (req: AuthedRequest, res) => {
  const socId = req.user!.role === 'super_admin' && req.query.society_id ? Number(req.query.society_id) : req.user!.society_id;
  const rows = db.prepare('SELECT * FROM blocks WHERE society_id = ? ORDER BY name').all(socId);
  res.json(rows);
});

coreRouter.post('/blocks', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { name, description, total_floors } = req.body ?? {};
  if (!name) {
    res.status(400).json({ error: 'Block name is required' });
    return;
  }
  const r = db.prepare('INSERT INTO blocks (society_id, name, description, total_floors) VALUES (?, ?, ?, ?)').run(
    req.user!.society_id, String(name).trim(), description || '', Number(total_floors || 1)
  );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

coreRouter.get('/streets', requireAuth, (req: AuthedRequest, res) => {
  const socId = req.user!.role === 'super_admin' && req.query.society_id ? Number(req.query.society_id) : req.user!.society_id;
  const rows = db.prepare(`
    SELECT st.*, b.name AS block_name
    FROM streets st
    LEFT JOIN blocks b ON b.id = st.block_id
    WHERE st.society_id = ? ORDER BY st.name
  `).all(socId);
  res.json(rows);
});

coreRouter.post('/streets', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { name, block_id } = req.body ?? {};
  if (!name) {
    res.status(400).json({ error: 'Street name is required' });
    return;
  }
  const r = db.prepare('INSERT INTO streets (society_id, block_id, name) VALUES (?, ?, ?)').run(
    req.user!.society_id, block_id ? Number(block_id) : null, String(name).trim()
  );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

coreRouter.get('/properties', requireAuth, (req: AuthedRequest, res) => {
  if (req.user!.role === 'resident') {
    const rows = db.prepare(`
      SELECT p.*, b.name AS block_name, st.name AS street_name, po.ownership_type, po.start_date
      FROM properties p
      JOIN property_ownerships po ON po.property_id = p.id
      LEFT JOIN blocks b ON b.id = p.block_id
      LEFT JOIN streets st ON st.id = p.street_id
      WHERE po.resident_id = ? AND po.is_primary = 1
    `).all(req.user!.resident_id);
    res.json(rows);
    return;
  }
  const socId = req.user!.role === 'super_admin' && req.query.society_id ? Number(req.query.society_id) : req.user!.society_id;
  const rows = db.prepare(`
    SELECT p.*, b.name AS block_name, st.name AS street_name,
           u.full_name AS owner_name, rp.id AS resident_id, rp.resident_code, po.ownership_type
    FROM properties p
    LEFT JOIN blocks b ON b.id = p.block_id
    LEFT JOIN streets st ON st.id = p.street_id
    LEFT JOIN property_ownerships po ON po.property_id = p.id AND po.is_primary = 1
    LEFT JOIN resident_profiles rp ON rp.id = po.resident_id
    LEFT JOIN users u ON u.id = rp.user_id
    WHERE p.society_id = ?
    ORDER BY p.property_number
  `).all(socId);
  res.json(rows);
});

coreRouter.post('/properties', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { block_id, street_id, property_number, property_type, floor_number, area_sqft, bedrooms, status, monthly_dues } = req.body ?? {};
  if (!property_number) {
    res.status(400).json({ error: 'Property number is required' });
    return;
  }
  const dup = db.prepare('SELECT id FROM properties WHERE society_id = ? AND property_number = ?').get(req.user!.society_id, String(property_number).trim());
  if (dup) {
    res.status(409).json({ error: 'Property number already exists in this society' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO properties (society_id, block_id, street_id, property_number, property_type, floor_number, area_sqft, bedrooms, status, monthly_dues)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user!.society_id,
    block_id ? Number(block_id) : null,
    street_id ? Number(street_id) : null,
    String(property_number).trim(),
    property_type || 'Apartment',
    Number(floor_number || 1),
    Number(area_sqft || 1200),
    Number(bedrooms || 2),
    status || 'Vacant',
    Number(monthly_dues || 150)
  );
  const pid = Number(r.lastInsertRowid);
  logAudit(req.user!, 'CREATE_PROPERTY', 'properties', pid, `Registered property ${property_number}`);
  res.status(201).json({ id: pid, message: 'Property registered' });
});

coreRouter.post('/properties/:id/assign', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const propId = Number(req.params.id);
  const { resident_id, ownership_type, start_date } = req.body ?? {};
  if (!resident_id) {
    res.status(400).json({ error: 'Resident selection is required' });
    return;
  }
  const prop = db.prepare('SELECT id, society_id, property_number FROM properties WHERE id = ?').get(propId) as
    | { id: number; society_id: number; property_number: string }
    | undefined;
  if (!prop || prop.society_id !== req.user!.society_id) {
    res.status(404).json({ error: 'Property not found in your society' });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE property_ownerships SET is_primary = 0 WHERE property_id = ?').run(propId);
    db.prepare(`
      INSERT INTO property_ownerships (society_id, property_id, resident_id, ownership_type, start_date, is_primary)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(req.user!.society_id, propId, Number(resident_id), ownership_type || 'Owner', start_date || new Date().toISOString().slice(0, 10));
    db.prepare("UPDATE properties SET status = 'Occupied', updated_at = datetime('now') WHERE id = ?").run(propId);
    db.prepare("UPDATE resident_profiles SET is_verified = 1, status = 'Active', updated_at = datetime('now') WHERE id = ?").run(Number(resident_id));
    db.exec('COMMIT;');
    logAudit(req.user!, 'ASSIGN_PROPERTY', 'property_ownerships', propId, `Assigned unit ${prop.property_number} to resident #${resident_id}`);
    res.json({ message: 'Property assigned successfully' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

// ========================
// RESIDENTS & FAMILY & VEHICLES & PARKING
// ========================
coreRouter.get('/residents', requireAuth, requireRoles('society_admin', 'security_guard'), (req: AuthedRequest, res) => {
  const rows = db.prepare(`
    SELECT rp.*, u.full_name, u.email, u.phone, u.is_active,
           p.id AS property_id, p.property_number, b.name AS block_name,
           (SELECT COALESCE(SUM(total_amount - paid_amount), 0) FROM invoices i WHERE i.resident_id = rp.id AND i.status != 'Paid') AS outstanding_dues
    FROM resident_profiles rp
    JOIN users u ON u.id = rp.user_id
    LEFT JOIN property_ownerships po ON po.resident_id = rp.id AND po.is_primary = 1
    LEFT JOIN properties p ON p.id = po.property_id
    LEFT JOIN blocks b ON b.id = p.block_id
    WHERE rp.society_id = ?
    ORDER BY u.full_name
  `).all(req.user!.society_id);
  res.json(rows);
});

coreRouter.post('/residents', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { full_name, email, phone, password, occupation, emergency_contact, property_id, ownership_type } = req.body ?? {};
  if (!full_name || !email || !phone || !password) {
    res.status(400).json({ error: 'Name, email, phone, and temporary password are required.' });
    return;
  }
  const dup = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(String(email).trim());
  if (dup) {
    res.status(409).json({ error: 'Email already exists' });
    return;
  }
  const roleRow = db.prepare("SELECT id FROM roles WHERE name = 'resident'").get() as { id: number };
  const hash = bcrypt.hashSync(String(password), 10);

  db.exec('BEGIN TRANSACTION;');
  try {
    const uRes = db.prepare(`
      INSERT INTO users (society_id, full_name, email, phone, password_hash, is_active, theme_preference)
      VALUES (?, ?, ?, ?, ?, 1, 'dark')
    `).run(req.user!.society_id, full_name.trim(), email.trim().toLowerCase(), phone.trim(), hash);
    const uid = Number(uRes.lastInsertRowid);
    db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)').run(uid, roleRow.id);
    const resCode = `RES-${req.user!.society_id}-${String(uid).padStart(4, '0')}`;
    const rpRes = db.prepare(`
      INSERT INTO resident_profiles (user_id, society_id, resident_code, emergency_contact, occupation, move_in_date, is_verified, status)
      VALUES (?, ?, ?, ?, ?, date('now'), 1, 'Active')
    `).run(uid, req.user!.society_id, resCode, emergency_contact || '', occupation || '');
    const rpId = Number(rpRes.lastInsertRowid);

    if (property_id) {
      db.prepare('UPDATE property_ownerships SET is_primary = 0 WHERE property_id = ?').run(Number(property_id));
      db.prepare(`
        INSERT INTO property_ownerships (society_id, property_id, resident_id, ownership_type, start_date, is_primary)
        VALUES (?, ?, ?, ?, date('now'), 1)
      `).run(req.user!.society_id, Number(property_id), rpId, ownership_type || 'Owner');
      db.prepare("UPDATE properties SET status = 'Occupied' WHERE id = ?").run(Number(property_id));
    }
    db.exec('COMMIT;');
    logAudit(req.user!, 'CREATE_RESIDENT', 'resident_profiles', rpId, `Created resident ${full_name} (${resCode})`);
    res.status(201).json({ id: rpId, resident_code: resCode, message: 'Resident created successfully' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

coreRouter.patch('/residents/:id/verify', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare("UPDATE resident_profiles SET is_verified = 1, status = 'Active', updated_at = datetime('now') WHERE id = ? AND society_id = ?").run(id, req.user!.society_id);
  logAudit(req.user!, 'VERIFY_RESIDENT', 'resident_profiles', id, `Verified resident #${id}`);
  res.json({ message: 'Resident verified' });
});

coreRouter.get('/family-members', requireAuth, requireRoles('society_admin', 'resident'), (req: AuthedRequest, res) => {
  if (req.user!.role === 'resident') {
    const rows = db.prepare('SELECT * FROM family_members WHERE resident_id = ? ORDER BY id DESC').all(req.user!.resident_id);
    res.json(rows);
    return;
  }
  const rows = db.prepare(`
    SELECT fm.*, u.full_name AS resident_name
    FROM family_members fm
    JOIN resident_profiles rp ON rp.id = fm.resident_id
    JOIN users u ON u.id = rp.user_id
    WHERE fm.society_id = ?
    ORDER BY fm.id DESC
  `).all(req.user!.society_id);
  res.json(rows);
});

coreRouter.post('/family-members', requireAuth, requireRoles('society_admin', 'resident'), (req: AuthedRequest, res) => {
  const { resident_id, full_name, relationship, age, phone } = req.body ?? {};
  const targetResId = req.user!.role === 'resident' ? req.user!.resident_id : Number(resident_id);
  if (!targetResId || !full_name || !relationship) {
    res.status(400).json({ error: 'Name and relationship are required' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO family_members (society_id, resident_id, full_name, relationship, age, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(req.user!.society_id, targetResId, full_name.trim(), relationship.trim(), age ? Number(age) : null, phone || null);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

coreRouter.delete('/family-members/:id', requireAuth, requireRoles('society_admin', 'resident'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (req.user!.role === 'resident') {
    db.prepare('DELETE FROM family_members WHERE id = ? AND resident_id = ?').run(id, req.user!.resident_id);
  } else {
    db.prepare('DELETE FROM family_members WHERE id = ? AND society_id = ?').run(id, req.user!.society_id);
  }
  res.json({ message: 'Removed family member' });
});

// Vehicles & Parking
coreRouter.get('/vehicles', requireAuth, requireRoles('society_admin', 'resident', 'security_guard'), (req: AuthedRequest, res) => {
  if (req.user!.role === 'resident') {
    const rows = db.prepare(`
      SELECT v.*, ps.slot_code, pa.status AS allocation_status
      FROM vehicles v
      LEFT JOIN parking_allocations pa ON pa.vehicle_id = v.id AND pa.status = 'Active'
      LEFT JOIN parking_slots ps ON ps.id = pa.parking_slot_id
      WHERE v.resident_id = ?
    `).all(req.user!.resident_id);
    res.json(rows);
    return;
  }
  const rows = db.prepare(`
    SELECT v.*, u.full_name AS resident_name, p.property_number, ps.slot_code
    FROM vehicles v
    JOIN resident_profiles rp ON rp.id = v.resident_id
    JOIN users u ON u.id = rp.user_id
    LEFT JOIN property_ownerships po ON po.resident_id = rp.id AND po.is_primary = 1
    LEFT JOIN properties p ON p.id = po.property_id
    LEFT JOIN parking_allocations pa ON pa.vehicle_id = v.id AND pa.status = 'Active'
    LEFT JOIN parking_slots ps ON ps.id = pa.parking_slot_id
    WHERE v.society_id = ?
    ORDER BY v.id DESC
  `).all(req.user!.society_id);
  res.json(rows);
});

coreRouter.post('/vehicles', requireAuth, requireRoles('society_admin', 'resident'), (req: AuthedRequest, res) => {
  const { resident_id, vehicle_type, make_model, plate_number, color } = req.body ?? {};
  const targetResId = req.user!.role === 'resident' ? req.user!.resident_id : Number(resident_id);
  if (!targetResId || !vehicle_type || !make_model || !plate_number) {
    res.status(400).json({ error: 'Vehicle type, model, and plate number are required' });
    return;
  }
  const dup = db.prepare('SELECT id FROM vehicles WHERE society_id = ? AND upper(plate_number) = upper(?)').get(req.user!.society_id, String(plate_number).trim());
  if (dup) {
    res.status(409).json({ error: 'Plate number already registered in this society' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO vehicles (society_id, resident_id, vehicle_type, make_model, plate_number, color)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(req.user!.society_id, targetResId, vehicle_type, make_model.trim(), plate_number.trim().toUpperCase(), color || 'Silver');
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

coreRouter.get('/parking', requireAuth, requireRoles('society_admin', 'resident'), (req: AuthedRequest, res) => {
  const slots = db.prepare(`
    SELECT ps.*, b.name AS block_name, pa.id AS allocation_id, pa.property_id, p.property_number, v.plate_number, u.full_name AS resident_name
    FROM parking_slots ps
    LEFT JOIN blocks b ON b.id = ps.block_id
    LEFT JOIN parking_allocations pa ON pa.parking_slot_id = ps.id AND pa.status = 'Active'
    LEFT JOIN properties p ON p.id = pa.property_id
    LEFT JOIN vehicles v ON v.id = pa.vehicle_id
    LEFT JOIN resident_profiles rp ON rp.id = v.resident_id
    LEFT JOIN users u ON u.id = rp.user_id
    WHERE ps.society_id = ?
    ORDER BY ps.slot_code
  `).all(req.user!.society_id);
  res.json(slots);
});

coreRouter.post('/parking/slots', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { slot_code, slot_type, block_id } = req.body ?? {};
  if (!slot_code) {
    res.status(400).json({ error: 'Slot code is required' });
    return;
  }
  const dup = db.prepare('SELECT id FROM parking_slots WHERE society_id = ? AND slot_code = ?').get(req.user!.society_id, slot_code.trim().toUpperCase());
  if (dup) {
    res.status(409).json({ error: 'Parking slot code already exists' });
    return;
  }
  const r = db.prepare('INSERT INTO parking_slots (society_id, block_id, slot_code, slot_type, is_occupied) VALUES (?, ?, ?, ?, 0)').run(
    req.user!.society_id, block_id ? Number(block_id) : null, slot_code.trim().toUpperCase(), slot_type || 'Covered'
  );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

coreRouter.post('/parking/allocate', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { parking_slot_id, property_id, vehicle_id } = req.body ?? {};
  if (!parking_slot_id || !property_id) {
    res.status(400).json({ error: 'Parking slot and property are required' });
    return;
  }
  const existing = db.prepare("SELECT id FROM parking_allocations WHERE parking_slot_id = ? AND status = 'Active'").get(Number(parking_slot_id));
  if (existing) {
    res.status(409).json({ error: 'Parking slot is already allocated. Release it first to avoid conflicts.' });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    const r = db.prepare(`
      INSERT INTO parking_allocations (society_id, parking_slot_id, property_id, vehicle_id, status)
      VALUES (?, ?, ?, ?, 'Active')
    `).run(req.user!.society_id, Number(parking_slot_id), Number(property_id), vehicle_id ? Number(vehicle_id) : null);
    db.prepare('UPDATE parking_slots SET is_occupied = 1 WHERE id = ?').run(Number(parking_slot_id));
    db.exec('COMMIT;');
    logAudit(req.user!, 'ALLOCATE_PARKING', 'parking_allocations', Number(r.lastInsertRowid), `Allocated slot #${parking_slot_id} to property #${property_id}`);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

coreRouter.post('/parking/release/:allocationId', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const allocId = Number(req.params.allocationId);
  const alloc = db.prepare('SELECT id, parking_slot_id, society_id FROM parking_allocations WHERE id = ?').get(allocId) as
    | { id: number; parking_slot_id: number; society_id: number }
    | undefined;
  if (!alloc || alloc.society_id !== req.user!.society_id) {
    res.status(404).json({ error: 'Allocation not found' });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare("UPDATE parking_allocations SET status = 'Released', released_at = datetime('now') WHERE id = ?").run(allocId);
    db.prepare('UPDATE parking_slots SET is_occupied = 0 WHERE id = ?').run(alloc.parking_slot_id);
    db.exec('COMMIT;');
    res.json({ message: 'Parking slot released' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});
