import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, requireRoles, logAudit, createNotification } from '../auth.ts';
import type { AuthedRequest } from '../auth.ts';

export const financeRouter = Router();

// ========================
// BILLING CATEGORIES & INVOICES
// ========================
financeRouter.get('/billing/categories', requireAuth, (req: AuthedRequest, res) => {
  const rows = db.prepare('SELECT * FROM billing_categories WHERE society_id = ? ORDER BY name').all(req.user!.society_id);
  res.json(rows);
});

financeRouter.post('/billing/categories', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { name, default_amount, is_recurring } = req.body ?? {};
  if (!name) {
    res.status(400).json({ error: 'Category name is required' });
    return;
  }
  const r = db.prepare('INSERT INTO billing_categories (society_id, name, default_amount, is_recurring) VALUES (?, ?, ?, ?)').run(
    req.user!.society_id, name.trim(), Number(default_amount || 0), is_recurring === false ? 0 : 1
  );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

financeRouter.get('/invoices', requireAuth, (req: AuthedRequest, res) => {
  let rows: Array<Record<string, unknown>> = [];
  if (req.user!.role === 'resident') {
    rows = db.prepare(`
      SELECT i.*, p.property_number, u.full_name AS resident_name, rp.resident_code, s.name AS society_name, s.address AS society_address, s.contact_email AS society_email
      FROM invoices i
      JOIN properties p ON p.id = i.property_id
      JOIN resident_profiles rp ON rp.id = i.resident_id
      JOIN users u ON u.id = rp.user_id
      JOIN societies s ON s.id = i.society_id
      WHERE i.resident_id = ?
      ORDER BY i.id DESC
    `).all(req.user!.resident_id) as Array<Record<string, unknown>>;
  } else {
    rows = db.prepare(`
      SELECT i.*, p.property_number, u.full_name AS resident_name, rp.resident_code, s.name AS society_name, s.address AS society_address, s.contact_email AS society_email
      FROM invoices i
      JOIN properties p ON p.id = i.property_id
      JOIN resident_profiles rp ON rp.id = i.resident_id
      JOIN users u ON u.id = rp.user_id
      JOIN societies s ON s.id = i.society_id
      WHERE i.society_id = ?
      ORDER BY i.id DESC
    `).all(req.user!.society_id) as Array<Record<string, unknown>>;
  }

  const items = db.prepare('SELECT * FROM invoice_items').all() as Array<{ invoice_id: number } & Record<string, unknown>>;
  const enriched = rows.map((inv) => ({
    ...inv,
    items: items.filter((it) => it.invoice_id === inv.id),
  }));
  res.json(enriched);
});

financeRouter.post('/invoices', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { resident_id, property_id, billing_month, due_date, late_fee, notes, items } = req.body ?? {};
  if (!resident_id || !billing_month || !due_date || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Resident, billing month, due date, and at least one line item are required' });
    return;
  }
  let targetPropId = property_id ? Number(property_id) : null;
  if (!targetPropId) {
    const own = db.prepare('SELECT property_id FROM property_ownerships WHERE resident_id = ? AND is_primary = 1 LIMIT 1').get(Number(resident_id)) as { property_id: number } | undefined;
    targetPropId = own?.property_id ?? null;
  }
  if (!targetPropId) {
    res.status(400).json({ error: 'Selected resident does not have an assigned property' });
    return;
  }

  const fee = Number(late_fee || 0);
  const itemsTotal = items.reduce((acc: number, it: { quantity?: number; unit_price: number }) => acc + Number(it.quantity || 1) * Number(it.unit_price), 0);
  const totalAmount = Number((itemsTotal + fee).toFixed(2));
  if (totalAmount <= 0) {
    res.status(400).json({ error: 'Invoice total must be greater than zero' });
    return;
  }

  const invNumber = `INV-${req.user!.society_id}-${billing_month.replace('-', '')}-${String(Math.floor(100 + Math.random() * 900))}`;
  const resUser = db.prepare('SELECT user_id FROM resident_profiles WHERE id = ?').get(Number(resident_id)) as { user_id: number } | undefined;

  db.exec('BEGIN TRANSACTION;');
  try {
    const invRes = db.prepare(`
      INSERT INTO invoices (society_id, property_id, resident_id, invoice_number, billing_month, issue_date, due_date, total_amount, paid_amount, late_fee, status, notes)
      VALUES (?, ?, ?, ?, ?, date('now'), ?, ?, 0, ?, 'Unpaid', ?)
    `).run(req.user!.society_id, targetPropId, Number(resident_id), invNumber, billing_month, due_date, totalAmount, fee, notes || '');
    const invId = Number(invRes.lastInsertRowid);

    const insItem = db.prepare(`
      INSERT INTO invoice_items (invoice_id, billing_category_id, description, quantity, unit_price, line_total)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const it of items as Array<{ billing_category_id?: number; description: string; quantity?: number; unit_price: number }>) {
      const q = Number(it.quantity || 1);
      const up = Number(it.unit_price);
      insItem.run(invId, it.billing_category_id ? Number(it.billing_category_id) : null, it.description.trim(), q, up, Number((q * up).toFixed(2)));
    }
    db.exec('COMMIT;');

    if (resUser) {
      createNotification(req.user!.society_id, resUser.user_id, 'resident', 'invoice', 'New Invoice Issued', `Invoice ${invNumber} for $${totalAmount.toFixed(2)} is due on ${due_date}.`);
    }
    logAudit(req.user!, 'CREATE_INVOICE', 'invoices', invId, `Generated ${invNumber} ($${totalAmount.toFixed(2)})`);
    res.status(201).json({ id: invId, invoice_number: invNumber });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

// ========================
// POS COLLECTION + PAYMENTS + AUTOMATIC RECEIPTS
// ========================
financeRouter.get('/pos/search-resident', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim();
  const rows = db.prepare(`
    SELECT rp.id AS resident_id, rp.resident_code, u.full_name, u.phone, u.email, p.property_number
    FROM resident_profiles rp
    JOIN users u ON u.id = rp.user_id
    LEFT JOIN property_ownerships po ON po.resident_id = rp.id AND po.is_primary = 1
    LEFT JOIN properties p ON p.id = po.property_id
    WHERE rp.society_id = ?
      AND (u.full_name LIKE ? OR rp.resident_code LIKE ? OR COALESCE(p.property_number, '') LIKE ?)
    ORDER BY u.full_name
  `).all(req.user!.society_id, `%${q}%`, `%${q}%`, `%${q}%`) as Array<Record<string, unknown>>;

  const withInvoices = rows.map((r) => {
    const unpaid = db.prepare(`
      SELECT * FROM invoices
      WHERE resident_id = ? AND status != 'Paid'
      ORDER BY due_date ASC
    `).all(r.resident_id as number);
    return { ...r, outstanding_invoices: unpaid };
  });
  res.json(withInvoices);
});

financeRouter.post('/pos/collect', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { resident_id, invoice_ids, amount, payment_method, idempotency_key, notes } = req.body ?? {};
  if (!resident_id || !Array.isArray(invoice_ids) || invoice_ids.length === 0 || !amount || !payment_method) {
    res.status(400).json({ error: 'Resident, selected invoice(s), payment amount, and payment method are required.' });
    return;
  }
  if (!['Cash', 'Bank Transfer (Verified)'].includes(payment_method)) {
    res.status(400).json({ error: 'Supported payment methods are Cash or Bank Transfer (Verified).' });
    return;
  }
  const payAmount = Number(amount);
  if (Number.isNaN(payAmount) || payAmount <= 0) {
    res.status(400).json({ error: 'Payment amount must be greater than zero.' });
    return;
  }

  if (idempotency_key) {
    const dupPos = db.prepare('SELECT id, transaction_code FROM pos_transactions WHERE idempotency_key = ?').get(String(idempotency_key)) as
      | { id: number; transaction_code: string }
      | undefined;
    if (dupPos) {
      res.status(409).json({ error: `Duplicate payment prevented (Transaction ${dupPos.transaction_code} already settled).` });
      return;
    }
  }

  const placeholders = invoice_ids.map(() => '?').join(',');
  const invoices = db.prepare(`
    SELECT * FROM invoices
    WHERE id IN (${placeholders}) AND society_id = ? AND resident_id = ?
    ORDER BY due_date ASC
  `).all(...invoice_ids.map(Number), req.user!.society_id, Number(resident_id)) as Array<{
    id: number;
    invoice_number: string;
    total_amount: number;
    paid_amount: number;
    status: string;
  }>;

  if (invoices.length !== invoice_ids.length) {
    res.status(400).json({ error: 'One or more selected invoices do not belong to this resident or society.' });
    return;
  }
  const totalBalance = invoices.reduce((acc, inv) => acc + (inv.total_amount - inv.paid_amount), 0);
  if (totalBalance <= 0) {
    res.status(400).json({ error: 'Selected invoice(s) are already fully paid.' });
    return;
  }
  if (payAmount > Number((totalBalance + 0.01).toFixed(2))) {
    res.status(400).json({ error: `Payment amount ($${payAmount.toFixed(2)}) exceeds outstanding balance ($${totalBalance.toFixed(2)}).` });
    return;
  }

  const resUser = db.prepare('SELECT user_id FROM resident_profiles WHERE id = ?').get(Number(resident_id)) as { user_id: number } | undefined;
  const txCode = `POS-${Date.now().toString().slice(-8)}`;
  const createdReceipts: Array<{ receipt_number: string; payment_reference: string; amount: number; invoice_number: string }> = [];

  db.exec('BEGIN TRANSACTION;');
  try {
    let remaining = payAmount;
    for (const inv of invoices) {
      if (remaining <= 0.001) break;
      const due = Number((inv.total_amount - inv.paid_amount).toFixed(2));
      if (due <= 0) continue;
      const applied = Number(Math.min(remaining, due).toFixed(2));
      remaining = Number((remaining - applied).toFixed(2));

      const newPaid = Number((inv.paid_amount + applied).toFixed(2));
      const newStatus = newPaid >= inv.total_amount - 0.01 ? 'Paid' : 'Partially Paid';
      db.prepare("UPDATE invoices SET paid_amount = ?, status = ?, updated_at = datetime('now') WHERE id = ?").run(newPaid, newStatus, inv.id);

      const payRef = `PAY-${Date.now().toString().slice(-6)}-${inv.id}`;
      const payRes = db.prepare(`
        INSERT INTO payments (society_id, invoice_id, resident_id, collected_by_id, payment_reference, amount, payment_method, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'Completed', ?)
      `).run(req.user!.society_id, inv.id, Number(resident_id), req.user!.id, payRef, applied, payment_method, notes || `POS ${txCode}`);
      const payId = Number(payRes.lastInsertRowid);

      const rcpNum = `RCP-${req.user!.society_id}-${new Date().getFullYear()}-${String(payId).padStart(4, '0')}`;
      db.prepare(`
        INSERT INTO payment_receipts (society_id, payment_id, invoice_id, resident_id, receipt_number, amount, payment_method)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(req.user!.society_id, payId, inv.id, Number(resident_id), rcpNum, applied, payment_method);

      createdReceipts.push({ receipt_number: rcpNum, payment_reference: payRef, amount: applied, invoice_number: inv.invoice_number });
    }

    db.prepare(`
      INSERT INTO pos_transactions (society_id, cashier_id, resident_id, transaction_code, idempotency_key, total_amount, payment_method, invoice_ids_json, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Settled')
    `).run(req.user!.society_id, req.user!.id, Number(resident_id), txCode, idempotency_key || txCode, payAmount, payment_method, JSON.stringify(invoice_ids));

    db.exec('COMMIT;');

    if (resUser) {
      createNotification(req.user!.society_id, resUser.user_id, 'resident', 'payment', 'Payment Receipt Generated', `Received $${payAmount.toFixed(2)} via ${payment_method}. Receipt ${createdReceipts[0]?.receipt_number || ''} is ready.`);
    }
    logAudit(req.user!, 'POS_COLLECTION', 'pos_transactions', txCode, `Collected $${payAmount.toFixed(2)} (${payment_method}) for resident #${resident_id}`);
    res.status(201).json({ transaction_code: txCode, total_paid: payAmount, receipts: createdReceipts });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

financeRouter.get('/payments', requireAuth, (req: AuthedRequest, res) => {
  if (req.user!.role === 'resident') {
    const rows = db.prepare(`
      SELECT py.*, i.invoice_number, pr.receipt_number
      FROM payments py
      JOIN invoices i ON i.id = py.invoice_id
      LEFT JOIN payment_receipts pr ON pr.payment_id = py.id
      WHERE py.resident_id = ?
      ORDER BY py.id DESC
    `).all(req.user!.resident_id);
    res.json(rows);
    return;
  }
  const rows = db.prepare(`
    SELECT py.*, i.invoice_number, u.full_name AS resident_name, p.property_number, c.full_name AS collected_by_name, pr.receipt_number
    FROM payments py
    JOIN invoices i ON i.id = py.invoice_id
    JOIN resident_profiles rp ON rp.id = py.resident_id
    JOIN users u ON u.id = rp.user_id
    JOIN properties p ON p.id = i.property_id
    LEFT JOIN users c ON c.id = py.collected_by_id
    LEFT JOIN payment_receipts pr ON pr.payment_id = py.id
    WHERE py.society_id = ?
    ORDER BY py.id DESC
  `).all(req.user!.society_id);
  res.json(rows);
});

financeRouter.get('/receipts', requireAuth, (req: AuthedRequest, res) => {
  const baseQuery = `
    SELECT pr.*, py.payment_reference, i.invoice_number, i.billing_month,
           u.full_name AS resident_name, u.email AS resident_email, rp.resident_code,
           p.property_number, s.name AS society_name, s.address AS society_address, s.contact_email AS society_email, s.contact_phone AS society_phone
    FROM payment_receipts pr
    JOIN payments py ON py.id = pr.payment_id
    JOIN invoices i ON i.id = pr.invoice_id
    JOIN resident_profiles rp ON rp.id = pr.resident_id
    JOIN users u ON u.id = rp.user_id
    JOIN properties p ON p.id = i.property_id
    JOIN societies s ON s.id = pr.society_id
  `;
  if (req.user!.role === 'resident') {
    const rows = db.prepare(`${baseQuery} WHERE pr.resident_id = ? ORDER BY pr.id DESC`).all(req.user!.resident_id);
    res.json(rows);
    return;
  }
  const rows = db.prepare(`${baseQuery} WHERE pr.society_id = ? ORDER BY pr.id DESC`).all(req.user!.society_id);
  res.json(rows);
});

// ========================
// FACILITIES & BOOKINGS
// ========================
financeRouter.get('/facilities', requireAuth, (req: AuthedRequest, res) => {
  const facilities = db.prepare('SELECT * FROM facilities WHERE society_id = ? ORDER BY name').all(req.user!.society_id);
  const bookings = req.user!.role === 'resident'
    ? db.prepare(`
        SELECT fb.*, f.name AS facility_name
        FROM facility_bookings fb
        JOIN facilities f ON f.id = fb.facility_id
        WHERE fb.resident_id = ?
        ORDER BY fb.booking_date DESC
      `).all(req.user!.resident_id)
    : db.prepare(`
        SELECT fb.*, f.name AS facility_name, u.full_name AS resident_name, p.property_number
        FROM facility_bookings fb
        JOIN facilities f ON f.id = fb.facility_id
        JOIN resident_profiles rp ON rp.id = fb.resident_id
        JOIN users u ON u.id = rp.user_id
        LEFT JOIN property_ownerships po ON po.resident_id = rp.id AND po.is_primary = 1
        LEFT JOIN properties p ON p.id = po.property_id
        WHERE fb.society_id = ?
        ORDER BY fb.booking_date DESC
      `).all(req.user!.society_id);

  res.json({ facilities, bookings });
});

financeRouter.post('/facilities', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { name, description, capacity, hourly_rate, open_time, close_time } = req.body ?? {};
  if (!name || !description) {
    res.status(400).json({ error: 'Facility name and description are required' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO facilities (society_id, name, description, capacity, hourly_rate, open_time, close_time, is_available)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `).run(req.user!.society_id, name.trim(), description.trim(), Number(capacity || 20), Number(hourly_rate || 0), open_time || '06:00', close_time || '22:00');
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

financeRouter.post('/facilities/bookings', requireAuth, requireRoles('resident', 'society_admin'), (req: AuthedRequest, res) => {
  const { facility_id, booking_date, start_time, end_time, purpose, resident_id } = req.body ?? {};
  const targetResId = req.user!.role === 'resident' ? req.user!.resident_id : Number(resident_id);
  if (!targetResId || !facility_id || !booking_date || !start_time || !end_time || !purpose) {
    res.status(400).json({ error: 'Facility, date, time window, and purpose are required' });
    return;
  }
  if (start_time >= end_time) {
    res.status(400).json({ error: 'End time must be after start time' });
    return;
  }
  const overlap = db.prepare(`
    SELECT id FROM facility_bookings
    WHERE facility_id = ? AND booking_date = ? AND status IN ('Pending', 'Approved')
      AND NOT (end_time <= ? OR start_time >= ?)
    LIMIT 1
  `).get(Number(facility_id), booking_date, start_time, end_time);
  if (overlap) {
    res.status(409).json({ error: 'Facility is already booked for an overlapping time window on that date.' });
    return;
  }
  const fac = db.prepare('SELECT hourly_rate, name FROM facilities WHERE id = ? AND society_id = ?').get(Number(facility_id), req.user!.society_id) as
    | { hourly_rate: number; name: string }
    | undefined;
  if (!fac) {
    res.status(404).json({ error: 'Facility not found' });
    return;
  }
  const [sh, sm] = start_time.split(':').map(Number);
  const [eh, em] = end_time.split(':').map(Number);
  const hours = Math.max(1, (eh * 60 + em - (sh * 60 + sm)) / 60);
  const fee = Number((hours * fac.hourly_rate).toFixed(2));

  const r = db.prepare(`
    INSERT INTO facility_bookings (society_id, facility_id, resident_id, booking_date, start_time, end_time, purpose, total_fee, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(req.user!.society_id, Number(facility_id), targetResId, booking_date, start_time, end_time, purpose.trim(), fee);
  const id = Number(r.lastInsertRowid);
  createNotification(req.user!.society_id, null, 'society_admin', 'booking', 'Facility Booking Request', `${fac.name} requested on ${booking_date} (${start_time}-${end_time})`);
  logAudit(req.user!, 'CREATE_BOOKING', 'facility_bookings', id, `Requested ${fac.name} on ${booking_date}`);
  res.status(201).json({ id, total_fee: fee });
});

financeRouter.patch('/facilities/bookings/:id', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!['Approved', 'Rejected'].includes(status)) {
    res.status(400).json({ error: 'Invalid booking status' });
    return;
  }
  const booking = db.prepare('SELECT id, society_id, resident_id, booking_date FROM facility_bookings WHERE id = ?').get(id) as
    | { id: number; society_id: number; resident_id: number; booking_date: string }
    | undefined;
  if (!booking || booking.society_id !== req.user!.society_id) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  db.prepare("UPDATE facility_bookings SET status = ?, reviewed_by_id = ?, updated_at = datetime('now') WHERE id = ?").run(status, req.user!.id, id);
  const resUser = db.prepare('SELECT user_id FROM resident_profiles WHERE id = ?').get(booking.resident_id) as { user_id: number } | undefined;
  if (resUser) {
    createNotification(req.user!.society_id, resUser.user_id, 'resident', 'booking', `Facility Booking ${status}`, `Your booking for ${booking.booking_date} was ${status.toLowerCase()}.`);
  }
  logAudit(req.user!, 'REVIEW_BOOKING', 'facility_bookings', id, `Booking #${id} ${status}`);
  res.json({ message: `Booking ${status}` });
});

// ========================
// SOCIETY EXPENSES
// ========================
financeRouter.get('/expenses', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const month = req.query.month ? String(req.query.month) : null;
  const rows = month
    ? db.prepare(`
        SELECT se.*, u.full_name AS recorded_by_name
        FROM society_expenses se
        JOIN users u ON u.id = se.recorded_by_id
        WHERE se.society_id = ? AND strftime('%Y-%m', se.expense_date) = ?
        ORDER BY se.expense_date DESC
      `).all(req.user!.society_id, month)
    : db.prepare(`
        SELECT se.*, u.full_name AS recorded_by_name
        FROM society_expenses se
        JOIN users u ON u.id = se.recorded_by_id
        WHERE se.society_id = ?
        ORDER BY se.expense_date DESC
      `).all(req.user!.society_id);
  res.json(rows);
});

financeRouter.post('/expenses', requireAuth, requireRoles('society_admin'), (req: AuthedRequest, res) => {
  const { category, title, amount, expense_date, reference_no, description } = req.body ?? {};
  if (!category || !title || !amount || !expense_date) {
    res.status(400).json({ error: 'Category, title, amount, and date are required' });
    return;
  }
  const r = db.prepare(`
    INSERT INTO society_expenses (society_id, recorded_by_id, category, title, amount, expense_date, reference_no, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(req.user!.society_id, req.user!.id, category.trim(), title.trim(), Number(amount), expense_date, reference_no || null, description || null);
  const id = Number(r.lastInsertRowid);
  logAudit(req.user!, 'RECORD_EXPENSE', 'society_expenses', id, `Recorded expense ${title} ($${Number(amount).toFixed(2)})`);
  res.status(201).json({ id });
});

// ========================
// ANALYTICS & DASHBOARD SUMMARIES (100% Real DB Queries)
// ========================
financeRouter.get('/dashboard/overview', requireAuth, (req: AuthedRequest, res) => {
  const role = req.user!.role;

  if (role === 'super_admin') {
    const societiesCount = (db.prepare('SELECT COUNT(*) as c FROM societies').get() as { c: number }).c;
    const usersCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    const propertiesCount = (db.prepare('SELECT COUNT(*) as c FROM properties').get() as { c: number }).c;
    const activeAccounts = (db.prepare('SELECT COUNT(*) as c FROM users WHERE is_active = 1').get() as { c: number }).c;

    const recentSocieties = db.prepare(`
      SELECT s.*, (SELECT COUNT(*) FROM properties p WHERE p.society_id = s.id) AS property_count
      FROM societies s ORDER BY s.id DESC LIMIT 5
    `).all();
    const recentActivities = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 8').all();
    const societyDistribution = db.prepare(`
      SELECT s.name, COUNT(p.id) AS value
      FROM societies s LEFT JOIN properties p ON p.society_id = s.id
      GROUP BY s.id
    `).all();
    const usersByRole = db.prepare(`
      SELECT r.display_name AS label, COUNT(ur.user_id) AS value
      FROM roles r LEFT JOIN user_roles ur ON ur.role_id = r.id
      GROUP BY r.id
    `).all();
    const monthlyInvoices = db.prepare(`
      SELECT billing_month AS month, COALESCE(SUM(total_amount), 0) AS billed, COALESCE(SUM(paid_amount), 0) AS collected
      FROM invoices GROUP BY billing_month ORDER BY billing_month ASC LIMIT 6
    `).all();

    res.json({
      kpis: {
        total_societies: societiesCount,
        total_users: usersCount,
        total_properties: propertiesCount,
        active_accounts: activeAccounts,
      },
      recent_societies: recentSocieties,
      recent_activities: recentActivities,
      society_distribution: societyDistribution,
      users_by_role: usersByRole,
      monthly_financials: monthlyInvoices,
    });
    return;
  }

  const socId = req.user!.society_id!;

  if (role === 'society_admin') {
    const totalResidents = (db.prepare('SELECT COUNT(*) as c FROM resident_profiles WHERE society_id = ?').get(socId) as { c: number }).c;
    const totalProperties = (db.prepare('SELECT COUNT(*) as c FROM properties WHERE society_id = ?').get(socId) as { c: number }).c;
    const todaysVisitors = (db.prepare("SELECT COUNT(*) as c FROM visitor_entries WHERE society_id = ? AND date(entry_time) = date('now')").get(socId) as { c: number }).c;
    const pendingComplaints = (db.prepare("SELECT COUNT(*) as c FROM complaints WHERE society_id = ? AND status != 'Resolved'").get(socId) as { c: number }).c;
    const outstandingDues = (db.prepare("SELECT COALESCE(SUM(total_amount - paid_amount), 0) as s FROM invoices WHERE society_id = ? AND status != 'Paid'").get(socId) as { s: number }).s;
    const monthlyCollections = (db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE society_id = ? AND strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')").get(socId) as { s: number }).s;

    const monthlyTrend = db.prepare(`
      SELECT billing_month AS month, COALESCE(SUM(total_amount), 0) AS billed, COALESCE(SUM(paid_amount), 0) AS collected
      FROM invoices WHERE society_id = ? GROUP BY billing_month ORDER BY billing_month ASC
    `).all(socId);
    const complaintDist = db.prepare(`
      SELECT status AS label, COUNT(*) AS value FROM complaints WHERE society_id = ? GROUP BY status
    `).all(socId);
    const visitorActivity = db.prepare(`
      SELECT date(entry_time) AS day, COUNT(*) AS count
      FROM visitor_entries WHERE society_id = ?
      GROUP BY date(entry_time) ORDER BY day DESC LIMIT 7
    `).all(socId);
    const recentPayments = db.prepare(`
      SELECT py.*, u.full_name AS resident_name, i.invoice_number
      FROM payments py
      JOIN resident_profiles rp ON rp.id = py.resident_id
      JOIN users u ON u.id = rp.user_id
      JOIN invoices i ON i.id = py.invoice_id
      WHERE py.society_id = ? ORDER BY py.id DESC LIMIT 5
    `).all(socId);
    const maintenanceOverview = db.prepare(`
      SELECT mr.*, p.property_number
      FROM maintenance_requests mr JOIN properties p ON p.id = mr.property_id
      WHERE mr.society_id = ? ORDER BY mr.id DESC LIMIT 5
    `).all(socId);
    const pendingBookings = db.prepare(`
      SELECT fb.*, f.name AS facility_name, u.full_name AS resident_name
      FROM facility_bookings fb
      JOIN facilities f ON f.id = fb.facility_id
      JOIN resident_profiles rp ON rp.id = fb.resident_id
      JOIN users u ON u.id = rp.user_id
      WHERE fb.society_id = ? AND fb.status = 'Pending'
    `).all(socId);
    const recentActivities = db.prepare('SELECT * FROM audit_logs WHERE society_id = ? ORDER BY id DESC LIMIT 6').all(socId);

    res.json({
      kpis: {
        total_residents: totalResidents,
        total_properties: totalProperties,
        todays_visitors: todaysVisitors,
        pending_complaints: pendingComplaints,
        outstanding_dues: outstandingDues,
        monthly_collections: monthlyCollections,
      },
      monthly_trend: monthlyTrend,
      complaint_distribution: complaintDist,
      visitor_activity: visitorActivity,
      recent_payments: recentPayments,
      maintenance_overview: maintenanceOverview,
      pending_approvals: pendingBookings,
      recent_activities: recentActivities,
    });
    return;
  }

  if (role === 'resident') {
    const rid = req.user!.resident_id!;
    const prop = db.prepare(`
      SELECT p.*, b.name AS block_name, st.name AS street_name, po.ownership_type
      FROM property_ownerships po
      JOIN properties p ON p.id = po.property_id
      LEFT JOIN blocks b ON b.id = p.block_id
      LEFT JOIN streets st ON st.id = p.street_id
      WHERE po.resident_id = ? AND po.is_primary = 1 LIMIT 1
    `).get(rid);
    const outstanding = (db.prepare("SELECT COALESCE(SUM(total_amount - paid_amount), 0) as s FROM invoices WHERE resident_id = ? AND status != 'Paid'").get(rid) as { s: number }).s;
    const expectedVisitors = (db.prepare("SELECT COUNT(*) as c FROM visitor_pre_registrations WHERE resident_id = ? AND status = 'Expected'").get(rid) as { c: number }).c;
    const openComplaints = (db.prepare("SELECT COUNT(*) as c FROM complaints WHERE resident_id = ? AND status != 'Resolved'").get(rid) as { c: number }).c;
    const activeMaint = (db.prepare("SELECT COUNT(*) as c FROM maintenance_requests WHERE resident_id = ? AND status != 'Completed'").get(rid) as { c: number }).c;
    const notices = db.prepare('SELECT * FROM notices WHERE society_id = ? AND is_published = 1 ORDER BY id DESC LIMIT 4').all(socId);
    const recentInvoices = db.prepare('SELECT * FROM invoices WHERE resident_id = ? ORDER BY id DESC LIMIT 4').all(rid);

    res.json({
      property: prop,
      kpis: {
        outstanding_dues: outstanding,
        expected_visitors: expectedVisitors,
        open_complaints: openComplaints,
        active_maintenance: activeMaint,
      },
      notices,
      recent_invoices: recentInvoices,
    });
    return;
  }

  if (role === 'security_guard') {
    const expectedToday = (db.prepare("SELECT COUNT(*) as c FROM visitor_pre_registrations WHERE society_id = ? AND status = 'Expected'").get(socId) as { c: number }).c;
    const insideNow = (db.prepare("SELECT COUNT(*) as c FROM visitor_entries WHERE society_id = ? AND status = 'Inside'").get(socId) as { c: number }).c;
    const exitedToday = (db.prepare("SELECT COUNT(*) as c FROM visitor_entries WHERE society_id = ? AND status = 'Exited' AND date(exit_time) = date('now')").get(socId) as { c: number }).c;
    const openIncidents = (db.prepare("SELECT COUNT(*) as c FROM security_incidents WHERE society_id = ? AND status = 'Open'").get(socId) as { c: number }).c;
    const currentShift = db.prepare('SELECT * FROM security_shifts WHERE guard_id = ? ORDER BY shift_date DESC LIMIT 1').get(req.user!.id);
    const insideList = db.prepare(`
      SELECT ve.*, p.property_number FROM visitor_entries ve
      JOIN properties p ON p.id = ve.property_id
      WHERE ve.society_id = ? AND ve.status = 'Inside' ORDER BY ve.id DESC
    `).all(socId);

    res.json({
      kpis: {
        expected_today: expectedToday,
        inside_now: insideNow,
        exited_today: exitedToday,
        open_incidents: openIncidents,
      },
      current_shift: currentShift,
      inside_list: insideList,
    });
    return;
  }

  // Staff dashboard
  const sid = req.user!.staff_id!;
  const assignedCount = (db.prepare("SELECT COUNT(*) as c FROM maintenance_assignments WHERE staff_id = ? AND status != 'Completed'").get(sid) as { c: number }).c;
  const completedCount = (db.prepare("SELECT COUNT(*) as c FROM maintenance_assignments WHERE staff_id = ? AND status = 'Completed'").get(sid) as { c: number }).c;
  const complaintTasks = (db.prepare("SELECT COUNT(*) as c FROM complaints WHERE assigned_staff_id = ? AND status != 'Resolved'").get(sid) as { c: number }).c;
  const todayAtt = db.prepare("SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = date('now')").get(sid);
  const myTasks = db.prepare(`
    SELECT ma.*, mr.request_number, mr.title, mr.priority, p.property_number
    FROM maintenance_assignments ma
    JOIN maintenance_requests mr ON mr.id = ma.maintenance_request_id
    JOIN properties p ON p.id = mr.property_id
    WHERE ma.staff_id = ? ORDER BY ma.id DESC LIMIT 6
  `).all(sid);

  res.json({
    kpis: {
      active_assignments: assignedCount,
      completed_tasks: completedCount,
      assigned_complaints: complaintTasks,
      checked_in_today: todayAtt ? 1 : 0,
    },
    today_attendance: todayAtt,
    my_tasks: myTasks,
  });
});

// Full Analytics Endpoint (for Analytics & Reports page with filters)
financeRouter.get('/analytics', requireAuth, requireRoles('super_admin', 'society_admin'), (req: AuthedRequest, res) => {
  const isSuper = req.user!.role === 'super_admin';
  const socId = isSuper ? (req.query.society_id ? Number(req.query.society_id) : null) : req.user!.society_id;
  const year = req.query.year ? String(req.query.year) : null;
  const month = req.query.month ? String(req.query.month) : null;

  const socWhere = socId ? 'AND society_id = ?' : '';
  const socParams = socId ? [socId] : [];

  const invFilter = `${socWhere} ${month ? "AND billing_month = ?" : year ? "AND substr(billing_month, 1, 4) = ?" : ''}`;
  const invParams = [...socParams, ...(month ? [month] : year ? [year] : [])];

  const expFilter = `${socWhere} ${month ? "AND strftime('%Y-%m', expense_date) = ?" : year ? "AND strftime('%Y', expense_date) = ?" : ''}`;
  const expParams = [...socParams, ...(month ? [month] : year ? [year] : [])];

  const invoiceStats = db.prepare(`
    SELECT COUNT(*) AS total_invoices,
           SUM(CASE WHEN status = 'Paid' THEN 1 ELSE 0 END) AS paid_invoices,
           SUM(CASE WHEN status != 'Paid' THEN 1 ELSE 0 END) AS unpaid_invoices,
           COALESCE(SUM(total_amount), 0) AS total_billed,
           COALESCE(SUM(paid_amount), 0) AS total_collected,
           COALESCE(SUM(total_amount - paid_amount), 0) AS outstanding_dues
    FROM invoices WHERE 1=1 ${invFilter}
  `).get(...invParams) as Record<string, number>;

  const totalExpenses = (db.prepare(`SELECT COALESCE(SUM(amount), 0) AS s FROM society_expenses WHERE 1=1 ${expFilter}`).get(...expParams) as { s: number }).s;
  const expensesByCategory = db.prepare(`
    SELECT category, COALESCE(SUM(amount), 0) AS total
    FROM society_expenses WHERE 1=1 ${expFilter} GROUP BY category
  `).all(...expParams);

  const revenueByMonth = db.prepare(`
    SELECT billing_month AS month, COALESCE(SUM(paid_amount), 0) AS revenue, COALESCE(SUM(total_amount), 0) AS billed
    FROM invoices WHERE 1=1 ${invFilter} GROUP BY billing_month ORDER BY billing_month ASC
  `).all(...invParams);

  const complaintStats = db.prepare(`
    SELECT status, COUNT(*) AS count FROM complaints WHERE 1=1 ${socWhere} GROUP BY status
  `).all(...socParams);

  const maintenanceStats = db.prepare(`
    SELECT status, COUNT(*) AS count FROM maintenance_requests WHERE 1=1 ${socWhere} GROUP BY status
  `).all(...socParams);

  const visitorTotal = (db.prepare(`SELECT COUNT(*) AS c FROM visitor_entries WHERE 1=1 ${socWhere}`).get(...socParams) as { c: number }).c;
  const bookingTotal = (db.prepare(`SELECT COUNT(*) AS c FROM facility_bookings WHERE 1=1 ${socWhere}`).get(...socParams) as { c: number }).c;
  const staffCompleted = (db.prepare(`SELECT COUNT(*) AS c FROM maintenance_assignments WHERE status = 'Completed' ${socWhere}`).get(...socParams) as { c: number }).c;
  const societiesTotal = (db.prepare('SELECT COUNT(*) AS c FROM societies').get() as { c: number }).c;
  const propertiesTotal = (db.prepare(`SELECT COUNT(*) AS c FROM properties WHERE 1=1 ${socWhere}`).get(...socParams) as { c: number }).c;
  const residentsTotal = (db.prepare(`SELECT COUNT(*) AS c FROM resident_profiles WHERE 1=1 ${socWhere}`).get(...socParams) as { c: number }).c;

  res.json({
    summary: {
      total_societies: societiesTotal,
      total_properties: propertiesTotal,
      total_residents: residentsTotal,
      total_visitors: visitorTotal,
      facility_bookings: bookingTotal,
      staff_completed_tasks: staffCompleted,
      total_expenses: totalExpenses,
      net_balance: Number(((invoiceStats.total_collected || 0) - totalExpenses).toFixed(2)),
      ...invoiceStats,
    },
    revenue_by_month: revenueByMonth,
    expenses_by_category: expensesByCategory,
    complaint_stats: complaintStats,
    maintenance_stats: maintenanceStats,
  });
});
