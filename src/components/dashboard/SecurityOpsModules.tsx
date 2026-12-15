import React, { useEffect, useState } from 'react';
import { QrCode, LogIn, LogOut, AlertTriangle, Clock, MessageSquareWarning, Wrench } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { SessionUser } from '../../lib/api.ts';
import { StatusLabel, EmptyState, TableSkeleton } from '../ui/Primitives.tsx';

type ToastFn = (type: 'success' | 'error' | 'info', text: string) => void;
const inputCls =
  'w-full px-3.5 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]';
const cardCls =
  'p-6 rounded-xl bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800';

// 1. VISITORS MODULE (Pre-registrations, Approvals, Gate Entry, Gate Exit, History)
export function VisitorsModule({
  user,
  mode = 'all',
  search,
  onToast,
}: {
  user: SessionUser;
  mode?: 'all' | 'expected' | 'entry' | 'exit' | 'history';
  search: string;
  onToast: ToastFn;
}) {
  const [preRegs, setPreRegs] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [preForm, setPreForm] = useState({ visitor_name: '', visitor_phone: '', purpose: 'Guest Visit', expected_date: new Date().toISOString().slice(0, 10), expected_time: '15:00', vehicle_plate: '' });
  const [passCode, setPassCode] = useState('');
  const [walkIn, setWalkIn] = useState({ property_id: '', visitor_name: '', visitor_phone: '', purpose: 'Delivery', notes: '' });

  const load = () => {
    setLoading(true);
    Promise.all([
      apiRequest<any[]>('/api/visitors/pre-registrations'),
      apiRequest<any[]>('/api/visitors/entries'),
      user.role !== 'resident' ? apiRequest<any[]>('/api/properties') : Promise.resolve([]),
    ])
      .then(([pr, en, props]) => {
        setPreRegs(pr);
        setEntries(en);
        setProperties(props);
        if (props.length > 0 && !walkIn.property_id) setWalkIn((w) => ({ ...w, property_id: String(props[0].id) }));
      })
      .catch((e) => onToast('error', e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [mode]);

  const registerVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiRequest<{ pass_code: string }>('/api/visitors/pre-registrations', { method: 'POST', body: preForm });
      onToast('success', `Visitor pre-registered. Pass Code: ${r.pass_code}`);
      setPreForm({ ...preForm, visitor_name: '', visitor_phone: '', vehicle_plate: '' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const checkInByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/visitors/check-in', { method: 'POST', body: { pass_code: passCode } });
      onToast('success', `Visitor pass ${passCode.toUpperCase()} verified and checked in`);
      setPassCode('');
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const checkInPreReg = async (id: number) => {
    try {
      await apiRequest('/api/visitors/check-in', { method: 'POST', body: { pre_registration_id: id } });
      onToast('success', 'Expected visitor checked in');
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const checkInWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/visitors/check-in', { method: 'POST', body: walkIn });
      onToast('success', 'Walk-in visitor checked in');
      setWalkIn({ ...walkIn, visitor_name: '', visitor_phone: '', notes: '' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const checkOut = async (id: number) => {
    try {
      await apiRequest(`/api/visitors/check-out/${id}`, { method: 'POST' });
      onToast('success', 'Visitor exit recorded');
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const updateApproval = async (id: number, approval_status: 'Approved' | 'Rejected') => {
    await apiRequest(`/api/visitors/pre-registrations/${id}/approval`, { method: 'PATCH', body: { approval_status } });
    onToast('info', `Visitor ${approval_status.toLowerCase()}`);
    load();
  };

  const q = search.toLowerCase();
  const filteredPre = preRegs.filter((p) => `${p.visitor_name} ${p.pass_code} ${p.property_number}`.toLowerCase().includes(q));
  const filteredEntries = entries.filter((e) => `${e.visitor_name} ${e.property_number} ${e.pass_code || ''}`.toLowerCase().includes(q));
  const insideEntries = filteredEntries.filter((e) => e.status === 'Inside');

  return (
    <div className="space-y-6">
      {/* Resident Pre-Registration Form */}
      {(user.role === 'resident' || mode === 'all') && (
        <form onSubmit={registerVisitor} className={cardCls}>
          <h2 className="font-display text-base font-semibold flex items-center gap-2 mb-4">
            <QrCode className="w-4 h-4 text-[#E8490F]" /> Pre-Register Expected Visitor
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input className={inputCls} required placeholder="Visitor Name" value={preForm.visitor_name} onChange={(e) => setPreForm({ ...preForm, visitor_name: e.target.value })} />
            <input className={inputCls} required placeholder="Phone Number" value={preForm.visitor_phone} onChange={(e) => setPreForm({ ...preForm, visitor_phone: e.target.value })} />
            <input className={inputCls} required placeholder="Purpose" value={preForm.purpose} onChange={(e) => setPreForm({ ...preForm, purpose: e.target.value })} />
            <input type="date" className={inputCls} required value={preForm.expected_date} onChange={(e) => setPreForm({ ...preForm, expected_date: e.target.value })} />
            <input type="time" className={inputCls} value={preForm.expected_time} onChange={(e) => setPreForm({ ...preForm, expected_time: e.target.value })} />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-xs font-semibold">Generate Pass</button>
          </div>
        </form>
      )}

      {/* Security Gate Check-In Controls */}
      {(user.role === 'security_guard' || user.role === 'society_admin') && (mode === 'entry' || mode === 'all') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={checkInByCode} className={`${cardCls} space-y-3`}>
            <h2 className="font-display text-base font-semibold flex items-center gap-2"><LogIn className="w-4 h-4 text-[#E8490F]" /> Verify Visitor Pass / QR Code</h2>
            <p className="text-xs text-neutral-500">Enter resident-issued pass code (e.g. SH-8492) to verify and log gate entry.</p>
            <div className="flex gap-2">
              <input className={`${inputCls} font-mono uppercase`} required placeholder="SH-XXXX" value={passCode} onChange={(e) => setPassCode(e.target.value)} />
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#E8490F] text-white text-xs font-semibold whitespace-nowrap">Verify &amp; Enter</button>
            </div>
          </form>

          <form onSubmit={checkInWalkIn} className={`${cardCls} space-y-3`}>
            <h2 className="font-display text-base font-semibold">Walk-In Visitor Entry</h2>
            <div className="grid grid-cols-2 gap-3">
              <select className={inputCls} required value={walkIn.property_id} onChange={(e) => setWalkIn({ ...walkIn, property_id: e.target.value })}>
                {properties.map((p) => <option key={p.id} value={p.id}>Unit {p.property_number}</option>)}
              </select>
              <input className={inputCls} required placeholder="Visitor Name" value={walkIn.visitor_name} onChange={(e) => setWalkIn({ ...walkIn, visitor_name: e.target.value })} />
              <input className={inputCls} required placeholder="Phone" value={walkIn.visitor_phone} onChange={(e) => setWalkIn({ ...walkIn, visitor_phone: e.target.value })} />
              <input className={inputCls} required placeholder="Purpose" value={walkIn.purpose} onChange={(e) => setWalkIn({ ...walkIn, purpose: e.target.value })} />
            </div>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#E8490F] text-white text-xs font-semibold">Log Walk-In Entry</button>
          </form>
        </div>
      )}

      {/* Expected Visitors Table */}
      {(mode === 'all' || mode === 'expected') && (
        <div className={cardCls}>
          <h2 className="font-display text-base font-semibold mb-4">Pre-Registered &amp; Expected Visitors</h2>
          {loading ? <TableSkeleton /> : filteredPre.length === 0 ? (
            <EmptyState title="No expected visitors" description="Pre-registered guest passes will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                    <th className="py-2 font-medium">Pass Code</th>
                    <th className="py-2 font-medium">Visitor</th>
                    <th className="py-2 font-medium">Unit</th>
                    <th className="py-2 font-medium">Schedule</th>
                    <th className="py-2 font-medium">Approval</th>
                    <th className="py-2 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPre.map((vp) => (
                    <tr key={vp.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                      <td className="py-2.5 font-mono font-semibold text-[#E8490F]">{vp.pass_code}</td>
                      <td className="py-2.5">{vp.visitor_name} <span className="text-xs text-neutral-500">· {vp.purpose}</span></td>
                      <td className="py-2.5 font-mono">{vp.property_number}</td>
                      <td className="py-2.5 font-mono text-xs">{vp.expected_date} {vp.expected_time}</td>
                      <td className="py-2.5"><StatusLabel status={vp.approval_status} /></td>
                      <td className="py-2.5"><StatusLabel status={vp.status} /></td>
                      <td className="py-2.5 text-right space-x-2">
                        {(user.role === 'security_guard' || user.role === 'society_admin') && vp.status === 'Expected' && vp.approval_status === 'Approved' && (
                          <button type="button" onClick={() => checkInPreReg(vp.id)} className="text-xs font-semibold text-[#E8490F] hover:underline">Check In</button>
                        )}
                        {user.role === 'resident' && vp.status === 'Expected' && (
                          <button type="button" onClick={() => updateApproval(vp.id, vp.approval_status === 'Approved' ? 'Rejected' : 'Approved')} className="text-xs font-medium text-neutral-500 hover:text-white">
                            {vp.approval_status === 'Approved' ? 'Revoke' : 'Approve'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Visitor Exit / Inside List */}
      {(mode === 'all' || mode === 'exit' || mode === 'history') && (
        <div className={cardCls}>
          <h2 className="font-display text-base font-semibold mb-4">
            {mode === 'exit' ? 'Visitors Currently Inside (Record Exit)' : 'Gate Entry & Exit Log'}
          </h2>
          {(mode === 'exit' ? insideEntries : filteredEntries).length === 0 ? (
            <EmptyState title="No visitor gate records" description="Gate entries and exits recorded by security officers appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                    <th className="py-2 font-medium">Visitor</th>
                    <th className="py-2 font-medium">Unit</th>
                    <th className="py-2 font-medium">Entry Guard</th>
                    <th className="py-2 font-medium">Entry Time</th>
                    <th className="py-2 font-medium">Exit Time</th>
                    <th className="py-2 font-medium">Status</th>
                    {(user.role === 'security_guard' || user.role === 'society_admin') && <th className="py-2 font-medium text-right">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {(mode === 'exit' ? insideEntries : filteredEntries).map((e) => (
                    <tr key={e.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                      <td className="py-2.5 font-medium">{e.visitor_name} <span className="text-xs text-neutral-500">({e.purpose})</span></td>
                      <td className="py-2.5 font-mono">{e.property_number}</td>
                      <td className="py-2.5 text-xs text-neutral-500">{e.guard_name}</td>
                      <td className="py-2.5 font-mono text-xs">{e.entry_time}</td>
                      <td className="py-2.5 font-mono text-xs">{e.exit_time || '—'}</td>
                      <td className="py-2.5"><StatusLabel status={e.status} /></td>
                      {(user.role === 'security_guard' || user.role === 'society_admin') && (
                        <td className="py-2.5 text-right">
                          {e.status === 'Inside' && (
                            <button type="button" onClick={() => checkOut(e.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-[#E8490F] hover:underline">
                              <LogOut className="w-3.5 h-3.5" /> Record Exit
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 2. SECURITY SHIFTS & INCIDENTS
export function SecurityModule({ view, onToast }: { view: 'shifts' | 'incidents'; onToast: ToastFn }) {
  const [shifts, setShifts] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [incForm, setIncForm] = useState({ title: '', location: '', severity: 'Medium', description: '' });

  const load = () => {
    apiRequest<any[]>('/api/security/shifts').then(setShifts).catch(() => {});
    apiRequest<any[]>('/api/security/incidents').then(setIncidents).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const reportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/security/incidents', { method: 'POST', body: incForm });
      onToast('success', 'Security incident logged');
      setIncForm({ title: '', location: '', severity: 'Medium', description: '' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const resolveIncident = async (id: number) => {
    await apiRequest(`/api/security/incidents/${id}`, { method: 'PATCH', body: { status: 'Resolved' } });
    onToast('success', 'Incident marked resolved');
    load();
  };

  if (view === 'shifts') {
    return (
      <div className={cardCls}>
        <h2 className="font-display text-base font-semibold flex items-center gap-2 mb-4"><Clock className="w-4 h-4 text-[#E8490F]" /> Assigned Security Shifts</h2>
        {shifts.length === 0 ? (
          <EmptyState title="No shifts scheduled" description="Gate guard shift assignments will appear here." />
        ) : (
          <div className="space-y-2.5">
            {shifts.map((s) => (
              <div key={s.id} className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-sm">
                <div>
                  <p className="font-semibold">{s.gate_name} · {s.guard_name}</p>
                  <p className="text-xs font-mono text-neutral-500">{s.shift_date} · {s.start_time} – {s.end_time}</p>
                </div>
                <StatusLabel status={s.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={reportIncident} className={`${cardCls} lg:col-span-4 space-y-3.5 h-fit`}>
        <h2 className="font-display text-base font-semibold flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-[#E8490F]" /> Report Security Incident</h2>
        <input className={inputCls} required placeholder="Incident Title" value={incForm.title} onChange={(e) => setIncForm({ ...incForm, title: e.target.value })} />
        <input className={inputCls} required placeholder="Location / Gate" value={incForm.location} onChange={(e) => setIncForm({ ...incForm, location: e.target.value })} />
        <select className={inputCls} value={incForm.severity} onChange={(e) => setIncForm({ ...incForm, severity: e.target.value })}>
          <option>Low</option><option>Medium</option><option>High</option><option>Critical</option>
        </select>
        <textarea rows={3} className={inputCls} required placeholder="Incident details..." value={incForm.description} onChange={(e) => setIncForm({ ...incForm, description: e.target.value })} />
        <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Submit Report</button>
      </form>

      <div className={`${cardCls} lg:col-span-8 space-y-3`}>
        <h2 className="font-display text-base font-semibold">Incident Log</h2>
        {incidents.map((inc) => (
          <div key={inc.id} className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold">{inc.title}</p>
                <StatusLabel status={inc.severity} />
              </div>
              <p className="text-xs text-neutral-500 mt-1">{inc.location} · Reported by {inc.reported_by_name}</p>
              <p className="text-xs text-neutral-400 mt-1">{inc.description}</p>
            </div>
            <div className="text-right space-y-1">
              <StatusLabel status={inc.status} />
              {inc.status !== 'Resolved' && (
                <button type="button" onClick={() => resolveIncident(inc.id)} className="block text-xs font-semibold text-[#E8490F] hover:underline">Resolve</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 3. COMPLAINTS MODULE
export function ComplaintsModule({ user, search, onToast }: { user: SessionUser; search: string; onToast: ToastFn }) {
  const [categories, setCategories] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [form, setForm] = useState({ category_id: '', title: '', description: '', priority: 'Medium' });

  const load = () => {
    Promise.all([
      apiRequest<{ categories: any[]; complaints: any[] }>('/api/complaints'),
      user.role === 'society_admin' ? apiRequest<{ staff: any[] }>('/api/staff') : Promise.resolve({ staff: [] }),
    ]).then(([c, s]) => {
      setCategories(c.categories);
      setComplaints(c.complaints);
      setStaffList(s.staff);
      if (c.categories.length > 0 && !form.category_id) setForm((f) => ({ ...f, category_id: String(c.categories[0].id) }));
    });
  };
  useEffect(() => { load(); }, []);

  const submitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiRequest<{ ticket_number: string }>('/api/complaints', { method: 'POST', body: form });
      onToast('success', `Complaint ${r.ticket_number} submitted`);
      setForm({ ...form, title: '', description: '' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const updateComplaint = async (id: number, patch: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/complaints/${id}`, { method: 'PATCH', body: patch });
      onToast('success', 'Complaint updated');
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const filtered = complaints.filter((c) => `${c.ticket_number} ${c.title} ${c.status}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {user.role === 'resident' && (
        <form onSubmit={submitComplaint} className={`${cardCls} lg:col-span-4 space-y-3.5 h-fit`}>
          <h2 className="font-display text-base font-semibold flex items-center gap-2"><MessageSquareWarning className="w-4 h-4 text-[#E8490F]" /> Submit Complaint</h2>
          <select className={inputCls} value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input className={inputCls} required placeholder="Subject" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <select className={inputCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
            <option>Low</option><option>Medium</option><option>High</option>
          </select>
          <textarea rows={3} className={inputCls} required placeholder="Describe the issue..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Submit Ticket</button>
        </form>
      )}

      <div className={`${cardCls} ${user.role === 'resident' ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-3`}>
        <h2 className="font-display text-base font-semibold">Complaint Tickets</h2>
        {filtered.length === 0 ? (
          <EmptyState title="No complaints" description="Submitted tickets and resolutions appear here." />
        ) : (
          <div className="space-y-3">
            {filtered.map((c) => (
              <div key={c.id} className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-[#E8490F] mr-2">{c.ticket_number}</span>
                    <span className="font-semibold text-sm">{c.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusLabel status={c.priority} />
                    <StatusLabel status={c.status} />
                  </div>
                </div>
                <p className="text-xs text-neutral-500">{c.category_name} · Unit {c.property_number || 'N/A'} {c.resident_name ? `· ${c.resident_name}` : ''}</p>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">{c.description}</p>
                {c.admin_response && <p className="text-xs text-emerald-500">Response: {c.admin_response}</p>}

                {(user.role === 'society_admin' || user.role === 'staff') && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    {user.role === 'society_admin' && (
                      <select
                        className="px-2.5 py-1.5 rounded-md bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-xs"
                        value={c.assigned_staff_id || ''}
                        onChange={(e) => updateComplaint(c.id, { assigned_staff_id: Number(e.target.value), status: 'In Progress' })}
                      >
                        <option value="">Assign Staff...</option>
                        {staffList.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.designation})</option>)}
                      </select>
                    )}
                    {c.status !== 'Resolved' && (
                      <button type="button" onClick={() => updateComplaint(c.id, { status: 'Resolved', admin_response: 'Issue resolved and verified.' })} className="px-3 py-1.5 rounded-md bg-[#E8490F] text-white text-xs font-semibold">
                        Mark Resolved
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// 4. MAINTENANCE MODULE (Requests, Staff Assignments, Staff Task Updates)
export function MaintenanceModule({ user, historyOnly = false, search, onToast }: { user: SessionUser; historyOnly?: boolean; search: string; onToast: ToastFn }) {
  const [categories, setCategories] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [form, setForm] = useState({ category_id: '', title: '', description: '', priority: 'Medium', preferred_date: new Date().toISOString().slice(0, 10) });
  const [noteMap, setNoteMap] = useState<Record<number, string>>({});

  const load = () => {
    Promise.all([
      apiRequest<{ categories: any[]; requests: any[] }>('/api/maintenance'),
      user.role === 'society_admin' ? apiRequest<{ staff: any[] }>('/api/staff') : Promise.resolve({ staff: [] }),
    ]).then(([m, s]) => {
      setCategories(m.categories);
      setRequests(m.requests);
      setStaffList(s.staff);
      if (m.categories.length > 0 && !form.category_id) setForm((f) => ({ ...f, category_id: String(m.categories[0].id) }));
    });
  };
  useEffect(() => { load(); }, [historyOnly]);

  const submitReq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiRequest<{ request_number: string }>('/api/maintenance', { method: 'POST', body: form });
      onToast('success', `Maintenance request ${r.request_number} created`);
      setForm({ ...form, title: '', description: '' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const assignStaff = async (reqId: number, staffId: number) => {
    if (!staffId) return;
    await apiRequest(`/api/maintenance/${reqId}/assign`, { method: 'POST', body: { staff_id: staffId } });
    onToast('success', 'Technician assigned');
    load();
  };

  const updateProgress = async (reqId: number, status: string) => {
    await apiRequest(`/api/maintenance/${reqId}/progress`, { method: 'PATCH', body: { status, completion_notes: noteMap[reqId] || undefined } });
    onToast('success', `Task marked ${status}`);
    load();
  };

  const filtered = requests
    .filter((r) => (historyOnly ? r.status === 'Completed' : true))
    .filter((r) => `${r.request_number} ${r.title} ${r.status}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {user.role === 'resident' && (
        <form onSubmit={submitReq} className={`${cardCls} lg:col-span-4 space-y-3.5 h-fit`}>
          <h2 className="font-display text-base font-semibold flex items-center gap-2"><Wrench className="w-4 h-4 text-[#E8490F]" /> Request Maintenance</h2>
          <select className={inputCls} value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input className={inputCls} required placeholder="Work Summary" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <select className={inputCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option>Low</option><option>Medium</option><option>High</option>
            </select>
            <input type="date" className={inputCls} value={form.preferred_date} onChange={(e) => setForm({ ...form, preferred_date: e.target.value })} />
          </div>
          <textarea rows={3} className={inputCls} required placeholder="Details..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Submit Request</button>
        </form>
      )}

      <div className={`${cardCls} ${user.role === 'resident' ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-3`}>
        <h2 className="font-display text-base font-semibold">{historyOnly ? 'Completed Task History' : 'Maintenance Work Orders'}</h2>
        {filtered.length === 0 ? (
          <EmptyState title="No maintenance orders" description="Assigned and requested maintenance tasks appear here." />
        ) : (
          <div className="space-y-3">
            {filtered.map((m) => (
              <div key={m.id} className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-[#E8490F] mr-2">{m.request_number}</span>
                    <span className="font-semibold text-sm">{m.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusLabel status={m.priority} />
                    <StatusLabel status={m.status} />
                  </div>
                </div>
                <p className="text-xs text-neutral-500">{m.category_name} · Unit {m.property_number} {m.assigned_staff_name ? `· Assigned: ${m.assigned_staff_name}` : ''}</p>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">{m.description}</p>
                {m.completion_notes && <p className="text-xs text-emerald-500">Notes: {m.completion_notes}</p>}

                {user.role === 'society_admin' && m.status !== 'Completed' && (
                  <div className="pt-2 flex flex-wrap gap-2 items-center">
                    <select
                      className="px-2.5 py-1.5 rounded-md bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-xs"
                      value={m.staff_id || ''}
                      onChange={(e) => assignStaff(m.id, Number(e.target.value))}
                    >
                      <option value="">Assign Technician...</option>
                      {staffList.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.designation})</option>)}
                    </select>
                  </div>
                )}

                {user.role === 'staff' && m.status !== 'Completed' && (
                  <div className="pt-2 flex flex-wrap gap-2 items-center">
                    <input
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-md bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-xs"
                      placeholder="Add completion notes..."
                      value={noteMap[m.id] || ''}
                      onChange={(e) => setNoteMap({ ...noteMap, [m.id]: e.target.value })}
                    />
                    <button type="button" onClick={() => updateProgress(m.id, 'In Progress')} className="px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-medium">
                      In Progress
                    </button>
                    <button type="button" onClick={() => updateProgress(m.id, 'Completed')} className="px-3 py-1.5 rounded-md bg-[#E8490F] text-white text-xs font-semibold">
                      Mark Completed
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// 5. STAFF & ATTENDANCE MODULE
export function StaffAttendanceModule({ user, onToast }: { user: SessionUser; onToast: ToastFn }) {
  const [data, setData] = useState<{ staff: any[]; attendance: any[] }>({ staff: [], attendance: [] });

  const load = () => apiRequest<{ staff: any[]; attendance: any[] }>('/api/staff').then(setData).catch(() => {});
  useEffect(() => { load(); }, []);

  const checkInOut = async () => {
    try {
      const r = await apiRequest<{ action: string; time: string }>('/api/staff/attendance/check-in', { method: 'POST', body: {} });
      onToast('success', r.action === 'checked_in' ? `Checked in at ${r.time}` : `Checked out at ${r.time}`);
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  return (
    <div className="space-y-6">
      {user.role === 'staff' && (
        <div className={`${cardCls} flex flex-wrap items-center justify-between gap-4`}>
          <div>
            <h2 className="font-display text-base font-semibold">Daily Attendance Clock</h2>
            <p className="text-xs text-neutral-500">Record shift check-in and check-out timestamps</p>
          </div>
          <button type="button" onClick={checkInOut} className="px-5 py-2.5 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-xs font-semibold">
            Clock In / Clock Out
          </button>
        </div>
      )}

      {user.role === 'society_admin' && (
        <div className={cardCls}>
          <h2 className="font-display text-base font-semibold mb-4">Society Staff Directory</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.staff.map((s) => (
              <div key={s.id} className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">{s.full_name} <span className="font-mono text-xs text-[#E8490F]">({s.staff_code})</span></p>
                  <p className="text-xs text-neutral-500">{s.designation} · {s.department} · {s.shift_type} Shift</p>
                </div>
                <StatusLabel status={s.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={cardCls}>
        <h2 className="font-display text-base font-semibold mb-4">Attendance Ledger</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                <th className="py-2 font-medium">Date</th>
                <th className="py-2 font-medium">Staff</th>
                <th className="py-2 font-medium">Check In</th>
                <th className="py-2 font-medium">Check Out</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.attendance.map((a) => (
                <tr key={a.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                  <td className="py-2.5 font-mono text-xs">{a.attendance_date}</td>
                  <td className="py-2.5 font-medium">{a.staff_name}</td>
                  <td className="py-2.5 font-mono text-xs">{a.check_in_time}</td>
                  <td className="py-2.5 font-mono text-xs">{a.check_out_time || 'Active'}</td>
                  <td className="py-2.5"><StatusLabel status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
