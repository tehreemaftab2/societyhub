import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, requireRoles, logAudit, createNotification } from '../auth.ts';
import type { AuthedRequest } from '../auth.ts';

export const operationsRouter = Router();

// ========================
// VISITORS & SECURITY
// ========================
operationsRouter.get('/visitors/pre-registrations', requireAuth, (req: AuthedRequest, res) => {
  if (req.user!.role === 'resident') {
    const rows = db.prepare(`
      SELECT vp.*, p.property_number
      FROM visitor_pre_registrations vp
      JOIN properties p ON p.id = vp.property_id
      WHERE vp.resident_id = ?
      ORDER BY vp.id DESC
    `).all(req.user!.resident_id);
    res.json(rows);
    return;
  }
  const rows = db.prepare(`
    SELECT vp.*, p.property_number, u.full_name AS resident_name
    FROM visitor_pre_registrations vp
    JOIN properties p ON p.id = vp.property_id
    JOIN resident_profiles rp ON rp.id = vp.resident_id
    JOIN users u ON u.id = rp.user_id
    WHERE vp.society_id = ?
    ORDER BY vp.id DESC
  `).all(req.user!.society_id);
  res.json(rows);
});

operationsRouter.post('/visitors/pre-registrations', requireAuth, requireRoles('society_admin', 'resident'), (req: AuthedRequest, res) => {
  const { visitor_name, visitor_phone, purpose, expected_date, expected_time, vehicle_plate, property_id, resident_id } = req.body ?? {};
  if (!visitor_name || !visitor_phone || !purpose || !expected_date) {
    res.status(400).json({ error: 'Visitor name, phone, purpose, and expected date are required' });
    return;
  }
  let targetResidentId = req.user!.resident_id;
  let targetPropertyId = property_id ? Number(property_id) : null;

  if (req.user!.role === 'society_admin') {
    targetResidentId = resident_id ? Number(resident_id) : null;
  }
  if (!targetResidentId) {
    res.status(400).json({ error: 'Resident profile required' });
    return;
  }
  if (!targetPropertyId) {
    const own = db.prepare('SELECT property_id FROM property_ownerships WHERE resident_id = ? AND is_primary = 1 LIMIT 1').get(targetResidentId) as { property_id: number } | undefined;
    targetPropertyId = own?.property_id ?? null;
  }
  if (!targetPropertyId) {
    res.status(400).json({ error: 'No property assigned to this resident' });
    return;
  }

  const passCode = `SH-${Math.floor(1000 + Math.random() * 9000)}`;
  const r = db.prepare(`
    INSERT INTO visitor_pre_registrations (society_id, property_id, resident_id, visitor_name, visitor_phone, purpose, expected_date, expected_time, pass_code, vehicle_plate, approval_status, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 'Expected')
  `).run(
    req.user!.society_id, targetPropertyId, targetResidentId,
    visitor_name.trim(), visitor_phone.trim(), purpose.trim(),
    expected_date, expected_time || '12:00', passCode, vehicle_plate || null
  );
  const newId = Number(r.lastInsertRowid);
  logAudit(req.user!, 'PRE_REGISTER_VISITOR', 'visitor_pre_registrations', newId, `Pass ${passCode} for ${visitor_name}`);
  createNotification(req.user!.society_id, null, 'security_guard', 'visitor', 'Visitor Pre-Registered', `${visitor_name} (Pass ${passCode}) expected on ${expected_date}.`);
  res.status(201).json({ id: newId, pass_code: passCode });
});

operationsRouter.patch('/visitors/pre-registrations/:id/approval', requireAuth, requireRoles('society_admin', 'resident'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { approval_status } = req.body ?? {};
  if (!['Approved', 'Rejected'].includes(approval_status)) {
    res.status(400).json({ error: 'Invalid approval status' });
    return;
  }
  db.prepare(`
    UPDATE visitor_pre_registrations
    SET approval_status = ?, status = CASE WHEN ? = 'Rejected' THEN 'Cancelled' ELSE status END, updated_at = datetime('now')
    WHERE id = ? AND society_id = ?
  `).run(approval_status, approval_status, id, req.user!.society_id);
  logAudit(req.user!, 'VISITOR_APPROVAL', 'visitor_pre_registrations', id, `Visitor pre-reg #${id} ${approval_status}`);
  res.json({ message: `Visitor ${approval_status}` });
});

operationsRouter.get('/visitors/entries', requireAuth, (req: AuthedRequest, res) => {
  if (req.user!.role === 'resident') {
    const rows = db.prepare(`
      SELECT ve.*, p.property_number, g.full_name AS guard_name, eg.full_name AS exit_guard_name
      FROM visitor_entries ve
      JOIN properties p ON p.id = ve.property_id
      JOIN property_ownerships po ON po.property_id = p.id AND po.is_primary = 1
      JOIN users g ON g.id = ve.guard_id
      LEFT JOIN users eg ON eg.id = ve.exit_guard_id
      WHERE po.resident_id = ?
      ORDER BY ve.id DESC
    `).all(req.user!.resident_id);
    res.json(rows);
    return;
  }
  const rows = db.prepare(`
    SELECT ve.*, p.property_number, g.full_name AS guard_name, eg.full_name AS exit_guard_name
    FROM visitor_entries ve
    JOIN properties p ON p.id = ve.property_id
    JOIN users g ON g.id = ve.guard_id
    LEFT JOIN users eg ON eg.id = ve.exit_guard_id
    WHERE ve.society_id = ?
    ORDER BY ve.id DESC
  `).all(req.user!.society_id);
  res.json(rows);
});

operationsRouter.post('/visitors/check-in', requireAuth, requireRoles('security_guard', 'society_admin'), (req: AuthedRequest, res) => {
  const { pre_registration_id, pass_code, property_id, visitor_name, visitor_phone, purpose, notes } = req.body ?? {};
  let preReg: { id: number; property_id: number; visitor_name: string; visitor_phone: string; purpose: string; pass_code: string; approval_status: string } | undefined;

  if (pre_registration_id || pass_code) {
    preReg = db.prepare(`
      SELECT id, property_id, visitor_name, visitor_phone, purpose, pass_code, approval_status
      FROM visitor_pre_registrations
      WHERE society_id = ? AND (id = ? OR pass_code = ?)
      LIMIT 1
    `).get(req.user!.society_id, pre_registration_id ? Number(pre_registration_id) : -1, pass_code ? String(pass_code).trim().toUpperCase() : '') as typeof preReg;

    if (!preReg) {
      res.status(404).json({ error: 'Visitor pass code not found in your society' });
      return;
    }
    if (preReg.approval_status !== 'Approved') {
      res.status(400).json({ error: `Visitor pass is ${preReg.approval_status}` });
      return;
    }
  }

  const finalPropId = preReg?.property_id ?? Number(property_id);
  const finalName = preReg?.visitor_name ?? visitor_name;
  const finalPhone = preReg?.visitor_phone ?? visitor_phone;
  const finalPurpose = preReg?.purpose ?? purpose;

  if (!finalPropId || !finalName || !finalPhone || !finalPurpose) {
    res.status(400).json({ error: 'Property, visitor name, phone, and purpose are required' });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    const r = db.prepare(`
      INSERT INTO visitor_entries (society_id, pre_registration_id, property_id, guard_id, visitor_name, visitor_phone, purpose, pass_code, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Inside', ?)
    `).run(
      req.user!.society_id, preReg?.id ?? null, finalPropId, req.user!.id,
      String(finalName).trim(), String(finalPhone).trim(), String(finalPurpose).trim(),
      preReg?.pass_code ?? null, notes || 'Checked in at gate'
    );
    if (preReg) {
      db.prepare("UPDATE visitor_pre_registrations SET status = 'Checked In', updated_at = datetime('now') WHERE id = ?").run(preReg.id);
    }
    db.exec('COMMIT;');
    const entryId = Number(r.lastInsertRowid);
    logAudit(req.user!, 'VISITOR_ENTRY', 'visitor_entries', entryId, `Checked in ${finalName} by ${req.user!.full_name}`);
    res.status(201).json({ id: entryId, message: 'Visitor checked in' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

operationsRouter.post('/visitors/check-out/:id', requireAuth, requireRoles('security_guard', 'society_admin'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const entry = db.prepare('SELECT id, society_id, pre_registration_id, visitor_name, status FROM visitor_entries WHERE id = ?').get(id) as
    | { id: number; society_id: number; pre_registration_id: number | null; visitor_name: string; status: string }
    | undefined;
  if (!entry || entry.society_id !== req.user!.society_id) {
    res.status(404).json({ error: 'Visitor entry not found' });
    return;
  }
  if (entry.status === 'Exited') {
    res.status(400).json({ error: 'Visitor already exited' });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare("UPDATE visitor_entries SET status = 'Exited', exit_time = datetime('now'), exit_guard_id = ?, updated_at = datetime('now') WHERE id = ?").run(req.user!.id, id);
    if (entry.pre_registration_id) {
      db.prepare("UPDATE visitor_pre_registrations SET status = 'Completed', updated_at = datetime('now') WHERE id = ?").run(entry.pre_registration_id);
    }
    db.exec('COMMIT;');
    logAudit(req.user!, 'VISITOR_EXIT', 'visitor_entries', id, `Checked out ${entry.visitor_name}`);
    res.json({ message: 'Visitor exit recorded' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

// Security Shifts & Incidents
operationsRouter.get('/security/shifts', requireAuth, requireRoles('society_admin', 'security_guard'), (req: AuthedRequest, res) => {
  if (req.user!.role === 'security_guard') {
    const rows = db.prepare(`
      SELECT ss.*, u.full_name AS guard_name
      FROM security_shifts ss
      JOIN users u ON u.id = ss.guard_id
      WHERE ss.guard_id = ?
      ORDER BY ss.shift_date DESC
    `).all(req.user!.id);
    res.json(rows);
    return;
  }
  const rows = db.prepare(`
    SELECT ss.*, u.full_name AS guard_name
    FROM security_shifts ss
    JOIN users u ON u.id = ss.guard_id
    WHERE ss.society_id = ?
    ORDER BY ss.shift_date DESC
  `).all(req.user!.society_id);
  res.json(rows);
});

operationsRouter.post('/security/shifts', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { guard_id, gate_name, shift_date, start_time, end_time, notes } = req.body ?? {};
  if (!guard_id || !gate_name || !shift_date || !start_time || !end_time) {
    res.status(400).json({ error: 'Guard, gate, date, and shift window are required' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO security_shifts (society_id, guard_id, gate_name, shift_date, start_time, end_time, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, 'Scheduled', ?)
  `).run(req.user!.society_id, Number(guard_id), gate_name, shift_date, start_time, end_time, notes || '');
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

operationsRouter.get('/security/incidents', requireAuth, requireRoles('society_admin', 'security_guard'), (req: AuthedRequest, res) => {
  const rows = db.prepare(`
    SELECT si.*, u.full_name AS reported_by_name
    FROM security_incidents si
    JOIN users u ON u.id = si.reported_by_id
    WHERE si.society_id = ?
    ORDER BY si.id DESC
  `).all(req.user!.society_id);
  res.json(rows);
});

operationsRouter.post('/security/incidents', requireAuth, requireRoles('society_admin', 'security_guard'), (req: AuthedRequest, res) => {
  const { title, location, severity, description } = req.body ?? {};
  if (!title || !location || !description) {
    res.status(400).json({ error: 'Title, location, and description are required' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO security_incidents (society_id, reported_by_id, title, location, severity, description, status)
    VALUES (?, ?, ?, ?, ?, ?, 'Open')
  `).run(req.user!.society_id, req.user!.id, title.trim(), location.trim(), severity || 'Medium', description.trim());
  const id = Number(r.lastInsertRowid);
  logAudit(req.user!, 'REPORT_INCIDENT', 'security_incidents', id, `Incident reported: ${title}`);
  createNotification(req.user!.society_id, null, 'society_admin', 'security', 'Security Incident Reported', `${title} at ${location} (${severity || 'Medium'})`);
  res.status(201).json({ id });
});

operationsRouter.patch('/security/incidents/:id', requireAuth, requireRoles('society_admin', 'security_guard'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  db.prepare(`
    UPDATE security_incidents
    SET status = ?, resolved_at = CASE WHEN ? = 'Resolved' THEN datetime('now') ELSE resolved_at END, updated_at = datetime('now')
    WHERE id = ? AND society_id = ?
  `).run(status, status, id, req.user!.society_id);
  res.json({ message: 'Incident updated' });
});

// ========================
// COMPLAINTS & MAINTENANCE
// ========================
operationsRouter.get('/complaints', requireAuth, (req: AuthedRequest, res) => {
  const categories = db.prepare('SELECT * FROM complaint_categories WHERE society_id = ? ORDER BY name').all(req.user!.society_id);
  let rows: unknown[] = [];
  if (req.user!.role === 'resident') {
    rows = db.prepare(`
      SELECT c.*, cc.name AS category_name, p.property_number, su.full_name AS assigned_staff_name
      FROM complaints c
      JOIN complaint_categories cc ON cc.id = c.category_id
      LEFT JOIN properties p ON p.id = c.property_id
      LEFT JOIN staff_profiles sp ON sp.id = c.assigned_staff_id
      LEFT JOIN users su ON su.id = sp.user_id
      WHERE c.resident_id = ?
      ORDER BY c.id DESC
    `).all(req.user!.resident_id);
  } else if (req.user!.role === 'staff') {
    rows = db.prepare(`
      SELECT c.*, cc.name AS category_name, p.property_number, ru.full_name AS resident_name
      FROM complaints c
      JOIN complaint_categories cc ON cc.id = c.category_id
      LEFT JOIN properties p ON p.id = c.property_id
      JOIN resident_profiles rp ON rp.id = c.resident_id
      JOIN users ru ON ru.id = rp.user_id
      WHERE c.assigned_staff_id = ?
      ORDER BY c.id DESC
    `).all(req.user!.staff_id);
  } else {
    rows = db.prepare(`
      SELECT c.*, cc.name AS category_name, p.property_number, ru.full_name AS resident_name, su.full_name AS assigned_staff_name
      FROM complaints c
      JOIN complaint_categories cc ON cc.id = c.category_id
      LEFT JOIN properties p ON p.id = c.property_id
      JOIN resident_profiles rp ON rp.id = c.resident_id
      JOIN users ru ON ru.id = rp.user_id
      LEFT JOIN staff_profiles sp ON sp.id = c.assigned_staff_id
      LEFT JOIN users su ON su.id = sp.user_id
      WHERE c.society_id = ?
      ORDER BY c.id DESC
    `).all(req.user!.society_id);
  }
  res.json({ categories, complaints: rows });
});

operationsRouter.post('/complaints', requireAuth, requireRoles('resident', 'society_admin'), (req: AuthedRequest, res) => {
  const { category_id, title, description, priority, resident_id, property_id } = req.body ?? {};
  const targetResId = req.user!.role === 'resident' ? req.user!.resident_id : Number(resident_id);
  if (!targetResId || !category_id || !title || !description) {
    res.status(400).json({ error: 'Category, title, and description are required' });
    return;
  }
  let targetPropId = property_id ? Number(property_id) : null;
  if (!targetPropId) {
    const own = db.prepare('SELECT property_id FROM property_ownerships WHERE resident_id = ? AND is_primary = 1 LIMIT 1').get(targetResId) as { property_id: number } | undefined;
    targetPropId = own?.property_id ?? null;
  }
  const ticket = `CMP-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`;
  const r = db.prepare(`
    INSERT INTO complaints (society_id, property_id, resident_id, category_id, ticket_number, title, description, priority, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open')
  `).run(req.user!.society_id, targetPropId, targetResId, Number(category_id), ticket, title.trim(), description.trim(), priority || 'Medium');
  const id = Number(r.lastInsertRowid);
  logAudit(req.user!, 'CREATE_COMPLAINT', 'complaints', id, `Submitted ticket ${ticket}: ${title}`);
  createNotification(req.user!.society_id, null, 'society_admin', 'complaint', 'New Complaint Submitted', `${ticket}: ${title} (${priority || 'Medium'})`);
  res.status(201).json({ id, ticket_number: ticket });
});

operationsRouter.patch('/complaints/:id', requireAuth, requireRoles('society_admin', 'staff'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { status, assigned_staff_id, admin_response } = req.body ?? {};
  const comp = db.prepare('SELECT id, society_id, resident_id, ticket_number FROM complaints WHERE id = ?').get(id) as
    | { id: number; society_id: number; resident_id: number; ticket_number: string }
    | undefined;
  if (!comp || comp.society_id !== req.user!.society_id) {
    res.status(404).json({ error: 'Complaint not found' });
    return;
  }
  db.prepare(`
    UPDATE complaints
    SET status = COALESCE(?, status),
        assigned_staff_id = COALESCE(?, assigned_staff_id),
        admin_response = COALESCE(?, admin_response),
        resolved_at = CASE WHEN ? = 'Resolved' THEN datetime('now') ELSE resolved_at END,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(status ?? null, assigned_staff_id ? Number(assigned_staff_id) : null, admin_response ?? null, status ?? null, id);

  logAudit(req.user!, 'UPDATE_COMPLAINT', 'complaints', id, `Updated ${comp.ticket_number} -> ${status || 'updated'}`);
  res.json({ message: 'Complaint updated' });
});

// Maintenance Requests & Assignments
operationsRouter.get('/maintenance', requireAuth, (req: AuthedRequest, res) => {
  const categories = db.prepare('SELECT * FROM maintenance_categories WHERE society_id = ? ORDER BY name').all(req.user!.society_id);
  let requests: unknown[] = [];
  if (req.user!.role === 'resident') {
    requests = db.prepare(`
      SELECT mr.*, mc.name AS category_name, p.property_number,
             ma.id AS assignment_id, ma.scheduled_date, ma.status AS assignment_status, ma.completion_notes,
             su.full_name AS assigned_staff_name
      FROM maintenance_requests mr
      JOIN maintenance_categories mc ON mc.id = mr.category_id
      JOIN properties p ON p.id = mr.property_id
      LEFT JOIN maintenance_assignments ma ON ma.maintenance_request_id = mr.id
      LEFT JOIN staff_profiles sp ON sp.id = ma.staff_id
      LEFT JOIN users su ON su.id = sp.user_id
      WHERE mr.resident_id = ?
      ORDER BY mr.id DESC
    `).all(req.user!.resident_id);
  } else if (req.user!.role === 'staff') {
    requests = db.prepare(`
      SELECT mr.*, mc.name AS category_name, p.property_number, ru.full_name AS resident_name,
             ma.id AS assignment_id, ma.scheduled_date, ma.status AS assignment_status, ma.completion_notes, ma.completed_at
      FROM maintenance_assignments ma
      JOIN maintenance_requests mr ON mr.id = ma.maintenance_request_id
      JOIN maintenance_categories mc ON mc.id = mr.category_id
      JOIN properties p ON p.id = mr.property_id
      JOIN resident_profiles rp ON rp.id = mr.resident_id
      JOIN users ru ON ru.id = rp.user_id
      WHERE ma.staff_id = ?
      ORDER BY ma.id DESC
    `).all(req.user!.staff_id);
  } else {
    requests = db.prepare(`
      SELECT mr.*, mc.name AS category_name, p.property_number, ru.full_name AS resident_name,
             ma.id AS assignment_id, ma.staff_id, ma.scheduled_date, ma.status AS assignment_status, ma.completion_notes,
             su.full_name AS assigned_staff_name
      FROM maintenance_requests mr
      JOIN maintenance_categories mc ON mc.id = mr.category_id
      JOIN properties p ON p.id = mr.property_id
      JOIN resident_profiles rp ON rp.id = mr.resident_id
      JOIN users ru ON ru.id = rp.user_id
      LEFT JOIN maintenance_assignments ma ON ma.maintenance_request_id = mr.id
      LEFT JOIN staff_profiles sp ON sp.id = ma.staff_id
      LEFT JOIN users su ON su.id = sp.user_id
      WHERE mr.society_id = ?
      ORDER BY mr.id DESC
    `).all(req.user!.society_id);
  }
  res.json({ categories, requests });
});

operationsRouter.post('/maintenance', requireAuth, requireRoles('resident', 'society_admin'), (req: AuthedRequest, res) => {
  const { category_id, title, description, priority, preferred_date, property_id, resident_id } = req.body ?? {};
  const targetResId = req.user!.role === 'resident' ? req.user!.resident_id : Number(resident_id);
  if (!targetResId || !category_id || !title || !description) {
    res.status(400).json({ error: 'Category, title, and description are required' });
    return;
  }
  let targetPropId = property_id ? Number(property_id) : null;
  if (!targetPropId) {
    const own = db.prepare('SELECT property_id FROM property_ownerships WHERE resident_id = ? AND is_primary = 1 LIMIT 1').get(targetResId) as { property_id: number } | undefined;
    targetPropId = own?.property_id ?? null;
  }
  if (!targetPropId) {
    res.status(400).json({ error: 'No property found for resident' });
    return;
  }
  const reqNum = `MNT-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`;
  const r = db.prepare(`
    INSERT INTO maintenance_requests (society_id, property_id, resident_id, category_id, request_number, title, description, priority, preferred_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(req.user!.society_id, targetPropId, targetResId, Number(category_id), reqNum, title.trim(), description.trim(), priority || 'Medium', preferred_date || new Date().toISOString().slice(0, 10));
  const id = Number(r.lastInsertRowid);
  logAudit(req.user!, 'CREATE_MAINTENANCE', 'maintenance_requests', id, `Created ${reqNum}`);
  createNotification(req.user!.society_id, null, 'society_admin', 'maintenance', 'New Maintenance Request', `${reqNum}: ${title}`);
  res.status(201).json({ id, request_number: reqNum });
});

operationsRouter.post('/maintenance/:id/assign', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const reqId = Number(req.params.id);
  const { staff_id, scheduled_date } = req.body ?? {};
  if (!staff_id) {
    res.status(400).json({ error: 'Staff selection is required' });
    return;
  }
  const mReq = db.prepare('SELECT id, society_id, request_number, title FROM maintenance_requests WHERE id = ?').get(reqId) as
    | { id: number; society_id: number; request_number: string; title: string }
    | undefined;
  if (!mReq || mReq.society_id !== req.user!.society_id) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }
  const staffRow = db.prepare('SELECT user_id FROM staff_profiles WHERE id = ? AND society_id = ?').get(Number(staff_id), req.user!.society_id) as { user_id: number } | undefined;
  if (!staffRow) {
    res.status(404).json({ error: 'Staff member not found in your society' });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('DELETE FROM maintenance_assignments WHERE maintenance_request_id = ?').run(reqId);
    db.prepare(`
      INSERT INTO maintenance_assignments (society_id, maintenance_request_id, staff_id, assigned_by_id, scheduled_date, status)
      VALUES (?, ?, ?, ?, ?, 'Assigned')
    `).run(req.user!.society_id, reqId, Number(staff_id), req.user!.id, scheduled_date || new Date().toISOString().slice(0, 10));
    db.prepare("UPDATE maintenance_requests SET status = 'Assigned', updated_at = datetime('now') WHERE id = ?").run(reqId);
    db.exec('COMMIT;');
    createNotification(req.user!.society_id, staffRow.user_id, 'staff', 'maintenance', 'New Maintenance Task Assigned', `${mReq.request_number}: ${mReq.title}`);
    logAudit(req.user!, 'ASSIGN_MAINTENANCE', 'maintenance_assignments', reqId, `Assigned ${mReq.request_number} to staff #${staff_id}`);
    res.json({ message: 'Staff assigned successfully' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

operationsRouter.patch('/maintenance/:id/progress', requireAuth, requireRoles('staff', 'society_admin'), (req: AuthedRequest, res) => {
  const reqId = Number(req.params.id);
  const { status, completion_notes } = req.body ?? {};
  if (!['In Progress', 'Completed', 'Assigned'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE maintenance_assignments
      SET status = ?,
          completion_notes = COALESCE(?, completion_notes),
          completed_at = CASE WHEN ? = 'Completed' THEN datetime('now') ELSE completed_at END,
          updated_at = datetime('now')
      WHERE maintenance_request_id = ? AND society_id = ?
    `).run(status, completion_notes || null, status, reqId, req.user!.society_id);

    db.prepare("UPDATE maintenance_requests SET status = ?, updated_at = datetime('now') WHERE id = ? AND society_id = ?").run(status, reqId, req.user!.society_id);
    db.exec('COMMIT;');
    logAudit(req.user!, 'UPDATE_MAINTENANCE', 'maintenance_requests', reqId, `Maintenance #${reqId} marked ${status}`);
    res.json({ message: 'Progress updated' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

// ========================
// STAFF & ATTENDANCE
// ========================
operationsRouter.get('/staff', requireAuth, requireRoles('society_admin', 'staff'), (req: AuthedRequest, res) => {
  const staff = db.prepare(`
    SELECT sp.*, u.full_name, u.email, u.phone, u.is_active
    FROM staff_profiles sp
    JOIN users u ON u.id = sp.user_id
    WHERE sp.society_id = ?
    ORDER BY u.full_name
  `).all(req.user!.society_id);

  const attendance = req.user!.role === 'staff'
    ? db.prepare(`
        SELECT sa.*, u.full_name AS staff_name
        FROM staff_attendance sa
        JOIN staff_profiles sp ON sp.id = sa.staff_id
        JOIN users u ON u.id = sp.user_id
        WHERE sa.staff_id = ?
        ORDER BY sa.attendance_date DESC
      `).all(req.user!.staff_id)
    : db.prepare(`
        SELECT sa.*, u.full_name AS staff_name, sp.designation
        FROM staff_attendance sa
        JOIN staff_profiles sp ON sp.id = sa.staff_id
        JOIN users u ON u.id = sp.user_id
        WHERE sa.society_id = ?
        ORDER BY sa.attendance_date DESC, sa.id DESC
      `).all(req.user!.society_id);

  res.json({ staff, attendance });
});

operationsRouter.post('/staff/attendance/check-in', requireAuth, requireRoles('staff', 'society_admin'), (req: AuthedRequest, res) => {
  const targetStaffId = req.user!.role === 'staff' ? req.user!.staff_id : Number(req.body?.staff_id);
  if (!targetStaffId) {
    res.status(400).json({ error: 'Staff ID required' });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);
  const existing = db.prepare('SELECT id, check_out_time FROM staff_attendance WHERE staff_id = ? AND attendance_date = ?').get(targetStaffId, today) as
    | { id: number; check_out_time: string | null }
    | undefined;

  if (existing) {
    if (!existing.check_out_time) {
      db.prepare("UPDATE staff_attendance SET check_out_time = ?, updated_at = datetime('now') WHERE id = ?").run(nowTime, existing.id);
      res.json({ action: 'checked_out', time: nowTime });
      return;
    }
    res.status(400).json({ error: 'Attendance already completed for today' });
    return;
  }
  db.prepare(`
    INSERT INTO staff_attendance (society_id, staff_id, attendance_date, check_in_time, status, notes)
    VALUES (?, ?, ?, ?, 'Present', ?)
  `).run(req.user!.society_id, targetStaffId, today, nowTime, req.body?.notes || 'Checked in via portal');
  res.status(201).json({ action: 'checked_in', time: nowTime });
});

// ========================
// NOTICES, NOTIFICATIONS, AUDIT LOGS, WORKFLOWS
// ========================
operationsRouter.get('/notices', requireAuth, (req: AuthedRequest, res) => {
  const rows = db.prepare(`
    SELECT n.*, u.full_name AS published_by_name
    FROM notices n
    JOIN users u ON u.id = n.published_by_id
    WHERE n.society_id = ?
    ORDER BY n.id DESC
  `).all(req.user!.society_id);
  res.json(rows);
});

operationsRouter.post('/notices', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { title, content, target_audience, priority, expiry_date } = req.body ?? {};
  if (!title || !content) {
    res.status(400).json({ error: 'Notice title and content are required' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO notices (society_id, published_by_id, title, content, target_audience, priority, expiry_date, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `).run(req.user!.society_id, req.user!.id, title.trim(), content.trim(), target_audience || 'All', priority || 'Normal', expiry_date || null);
  const id = Number(r.lastInsertRowid);
  createNotification(req.user!.society_id, null, null, 'notice', `Notice: ${title.trim()}`, content.trim().slice(0, 120));
  logAudit(req.user!, 'PUBLISH_NOTICE', 'notices', id, `Published notice: ${title.trim()}`);
  res.status(201).json({ id });
});

operationsRouter.patch('/notices/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT read_by_json FROM notices WHERE id = ? AND society_id = ?').get(id, req.user!.society_id) as { read_by_json: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Notice not found' });
    return;
  }
  const arr = JSON.parse(row.read_by_json || '[]') as number[];
  if (!arr.includes(req.user!.id)) arr.push(req.user!.id);
  db.prepare('UPDATE notices SET read_by_json = ? WHERE id = ?').run(JSON.stringify(arr), id);
  res.json({ read_count: arr.length });
});

operationsRouter.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  let rows: unknown[] = [];
  if (req.user!.role === 'super_admin') {
    rows = db.prepare(`
      SELECT * FROM notifications
      WHERE user_id = ? OR target_role = 'super_admin' OR (society_id IS NULL AND user_id IS NULL)
      ORDER BY id DESC LIMIT 60
    `).all(req.user!.id);
  } else {
    rows = db.prepare(`
      SELECT * FROM notifications
      WHERE society_id = ? AND (user_id = ? OR (user_id IS NULL AND (target_role IS NULL OR target_role = ?)))
      ORDER BY id DESC LIMIT 60
    `).all(req.user!.society_id, req.user!.id, req.user!.role);
  }
  res.json(rows);
});

operationsRouter.patch('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  db.prepare("UPDATE notifications SET is_read = 1, updated_at = datetime('now') WHERE id = ?").run(Number(req.params.id));
  res.json({ message: 'Marked as read' });
});

operationsRouter.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  if (req.user!.role === 'super_admin') {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? OR target_role = 'super_admin'").run(req.user!.id);
  } else {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE society_id = ? AND (user_id = ? OR target_role = ? OR target_role IS NULL)").run(req.user!.society_id, req.user!.id, req.user!.role);
  }
  res.json({ message: 'All notifications marked read' });
});

operationsRouter.get('/audit-logs', requireAuth, requireRoles('super_admin', 'society_admin'), (req: AuthedRequest, res) => {
  if (req.user!.role === 'super_admin') {
    const rows = db.prepare(`
      SELECT a.*, s.name AS society_name
      FROM audit_logs a
      LEFT JOIN societies s ON s.id = a.society_id
      ORDER BY a.id DESC LIMIT 150
    `).all();
    res.json(rows);
    return;
  }
  const rows = db.prepare(`
    SELECT a.*, s.name AS society_name
    FROM audit_logs a
    LEFT JOIN societies s ON s.id = a.society_id
    WHERE a.society_id = ?
    ORDER BY a.id DESC LIMIT 150
  `).all(req.user!.society_id);
  res.json(rows);
});

// SOP Workflows
operationsRouter.get('/workflows', requireAuth, requireRoles('society_admin', 'staff'), (req: AuthedRequest, res) => {
  const workflows = db.prepare(`
    SELECT w.*, u.full_name AS created_by_name
    FROM sop_workflows w
    JOIN users u ON u.id = w.created_by_id
    WHERE w.society_id = ?
    ORDER BY w.id DESC
  `).all(req.user!.society_id) as Array<Record<string, unknown>>;

  const steps = db.prepare(`
    SELECT ws.*, u.full_name AS completed_by_name
    FROM workflow_steps ws
    JOIN sop_workflows w ON w.id = ws.workflow_id
    LEFT JOIN users u ON u.id = ws.completed_by_id
    WHERE w.society_id = ?
    ORDER BY ws.workflow_id, ws.step_order
  `).all(req.user!.society_id) as Array<{ workflow_id: number } & Record<string, unknown>>;

  const enriched = workflows.map((wf) => ({
    ...wf,
    steps: steps.filter((s) => s.workflow_id === wf.id),
  }));
  res.json(enriched);
});

operationsRouter.post('/workflows', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { title, category, description, steps } = req.body ?? {};
  if (!title || !description || !Array.isArray(steps) || steps.length === 0) {
    res.status(400).json({ error: 'Workflow title, description, and at least one step are required' });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    const wfRes = db.prepare(`
      INSERT INTO sop_workflows (society_id, created_by_id, title, category, description, status)
      VALUES (?, ?, ?, ?, ?, 'In Progress')
    `).run(req.user!.society_id, req.user!.id, title.trim(), category || 'Operations', description.trim());
    const wfId = Number(wfRes.lastInsertRowid);

    const insStep = db.prepare(`
      INSERT INTO workflow_steps (workflow_id, step_order, title, assigned_role, requires_approval, status)
      VALUES (?, ?, ?, ?, ?, 'Pending')
    `);
    steps.forEach((st: { title: string; assigned_role?: string; requires_approval?: boolean }, idx: number) => {
      insStep.run(wfId, idx + 1, st.title.trim(), st.assigned_role || 'society_admin', st.requires_approval === false ? 0 : 1);
    });
    db.exec('COMMIT;');
    logAudit(req.user!, 'CREATE_WORKFLOW', 'sop_workflows', wfId, `Created SOP workflow: ${title}`);
    res.status(201).json({ id: wfId });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

operationsRouter.patch('/workflows/steps/:stepId', requireAuth, requireRoles('society_admin', 'staff'), (req: AuthedRequest, res) => {
  const stepId = Number(req.params.stepId);
  const { status, notes } = req.body ?? {};
  const step = db.prepare(`
    SELECT ws.id, ws.workflow_id, w.society_id
    FROM workflow_steps ws
    JOIN sop_workflows w ON w.id = ws.workflow_id
    WHERE ws.id = ?
  `).get(stepId) as { id: number; workflow_id: number; society_id: number } | undefined;

  if (!step || step.society_id !== req.user!.society_id) {
    res.status(404).json({ error: 'Workflow step not found' });
    return;
  }
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE workflow_steps
      SET status = ?,
          notes = COALESCE(?, notes),
          completed_by_id = CASE WHEN ? = 'Completed' THEN ? ELSE completed_by_id END,
          completed_at = CASE WHEN ? = 'Completed' THEN datetime('now') ELSE completed_at END,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(status, notes || null, status, req.user!.id, status, stepId);

    const pending = db.prepare("SELECT COUNT(*) as c FROM workflow_steps WHERE workflow_id = ? AND status != 'Completed'").get(step.workflow_id) as { c: number };
    db.prepare("UPDATE sop_workflows SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      pending.c === 0 ? 'Completed' : 'In Progress',
      step.workflow_id
    );
    db.exec('COMMIT;');
    logAudit(req.user!, 'UPDATE_WORKFLOW_STEP', 'workflow_steps', stepId, `Step #${stepId} set to ${status}`);
    res.json({ message: 'Step updated' });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});
