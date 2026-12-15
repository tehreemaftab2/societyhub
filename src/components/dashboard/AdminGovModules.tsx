import React, { useEffect, useState } from 'react';
import { Plus, Check, Power, Sun, Moon, Bell, Shield } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { SessionUser } from '../../lib/api.ts';
import { Modal, StatusLabel, EmptyState, TableSkeleton } from '../ui/Primitives.tsx';

type ToastFn = (type: 'success' | 'error' | 'info', text: string) => void;

const inputCls =
  'w-full px-3.5 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]';
const cardCls =
  'p-6 rounded-xl bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800';

// 1. SOCIETIES MODULE (Super Admin)
export function SocietiesModule({ search, onToast }: { search: string; onToast: ToastFn }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    address: '',
    city: '',
    state: '',
    postal_code: '',
    contact_email: '',
    contact_phone: '',
    total_units: '100',
  });

  const load = () => {
    setLoading(true);
    apiRequest<any[]>('/api/societies')
      .then(setRows)
      .catch((e) => onToast('error', e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditId(null);
    setForm({ name: '', code: '', address: '', city: '', state: '', postal_code: '', contact_email: '', contact_phone: '', total_units: '100' });
    setModalOpen(true);
  };

  const openEdit = (s: any) => {
    setEditId(s.id);
    setForm({
      name: s.name,
      code: s.code,
      address: s.address,
      city: s.city,
      state: s.state,
      postal_code: s.postal_code,
      contact_email: s.contact_email,
      contact_phone: s.contact_phone,
      total_units: String(s.total_units || 0),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editId) {
        await apiRequest(`/api/societies/${editId}`, { method: 'PUT', body: form });
        onToast('success', 'Society updated successfully');
      } else {
        await apiRequest('/api/societies', { method: 'POST', body: form });
        onToast('success', 'New society created');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const toggleStatus = async (s: any) => {
    try {
      await apiRequest(`/api/societies/${s.id}`, { method: 'PUT', body: { is_active: !s.is_active } });
      onToast('success', `${s.name} ${s.is_active ? 'deactivated' : 'activated'}`);
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const filtered = rows.filter((r) =>
    `${r.name} ${r.code} ${r.city}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={cardCls}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-base font-semibold">Registered Residential Societies</h2>
          <p className="text-xs text-neutral-500">Create, configure, and govern active residential communities</p>
        </div>
        <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Add Society
        </button>
      </div>

      {loading ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState title="No societies found" description="Create your first residential society to begin onboarding units and admins." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                <th className="py-2.5 font-medium">Society</th>
                <th className="py-2.5 font-medium">Code</th>
                <th className="py-2.5 font-medium">Location</th>
                <th className="py-2.5 font-medium">Admin</th>
                <th className="py-2.5 font-medium text-right">Units</th>
                <th className="py-2.5 font-medium">Status</th>
                <th className="py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} className="border-b border-neutral-100 dark:border-neutral-800/60 hover:bg-neutral-50 dark:hover:bg-[#1B1B1B]">
                  <td className="py-3 font-medium">{s.name}</td>
                  <td className="py-3 font-mono text-xs">{s.code}</td>
                  <td className="py-3 text-neutral-500">{s.city}, {s.state}</td>
                  <td className="py-3 text-neutral-500">{s.admin_name || 'Unassigned'}</td>
                  <td className="py-3 text-right font-mono tabular-nums">{s.property_count}/{s.total_units}</td>
                  <td className="py-3"><StatusLabel status={s.is_active ? 'Active' : 'Inactive'} /></td>
                  <td className="py-3 text-right space-x-2">
                    <button type="button" onClick={() => openEdit(s)} className="text-xs font-medium text-[#E8490F] hover:underline">Edit</button>
                    <button type="button" onClick={() => toggleStatus(s)} className="text-xs font-medium text-neutral-500 hover:text-white">
                      {s.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editId ? 'Edit Society' : 'Create Society'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Society Name *</label>
              <input className={inputCls} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Society Code *</label>
              <input className={inputCls} required disabled={!!editId} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="SOC-MAP-03" />
            </div>
          </div>
          <div>
            <label className="block text-xs mb-1 text-neutral-500">Address *</label>
            <input className={inputCls} required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs mb-1 text-neutral-500">City *</label>
              <input className={inputCls} required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs mb-1 text-neutral-500">State *</label>
              <input className={inputCls} required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Total Units</label>
              <input type="number" className={inputCls} value={form.total_units} onChange={(e) => setForm({ ...form, total_units: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Contact Email *</label>
              <input type="email" className={inputCls} required value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Contact Phone</label>
              <input className={inputCls} value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-sm font-semibold">
            {editId ? 'Save Changes' : 'Create Society'}
          </button>
        </form>
      </Modal>
    </div>
  );
}

// 2. USERS MODULE (Super Admin & Society Admin)
export function UsersModule({ user, search, onToast }: { user: SessionUser; search: string; onToast: ToastFn }) {
  const [rows, setRows] = useState<any[]>([]);
  const [societies, setSocieties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role_name: user.role === 'super_admin' ? 'society_admin' : 'resident',
    society_id: user.society_id ? String(user.society_id) : '',
    designation: 'Facility Technician',
    department: 'Maintenance',
  });

  const load = () => {
    setLoading(true);
    Promise.all([
      apiRequest<any[]>('/api/users'),
      apiRequest<any[]>('/api/societies'),
    ])
      .then(([u, s]) => {
        setRows(u);
        setSocieties(s);
        if (!form.society_id && s.length > 0) setForm((prev) => ({ ...prev, society_id: String(s[0].id) }));
      })
      .catch((e) => onToast('error', e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/users', { method: 'POST', body: form });
      onToast('success', 'User account created');
      setModalOpen(false);
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const toggleUser = async (id: number) => {
    try {
      await apiRequest(`/api/users/${id}/toggle`, { method: 'PATCH' });
      onToast('success', 'User status updated');
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const filtered = rows.filter((r) =>
    `${r.full_name} ${r.email} ${r.role_display} ${r.society_name || ''}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={cardCls}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-base font-semibold">User Directory &amp; Provisioning</h2>
          <p className="text-xs text-neutral-500">Manage authenticated accounts and role assignments</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Provision User
        </button>
      </div>

      {loading ? <TableSkeleton /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                <th className="py-2.5 font-medium">Name</th>
                <th className="py-2.5 font-medium">Email</th>
                <th className="py-2.5 font-medium">Role</th>
                <th className="py-2.5 font-medium">Society</th>
                <th className="py-2.5 font-medium">Status</th>
                <th className="py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                  <td className="py-3 font-medium">{u.full_name}</td>
                  <td className="py-3 font-mono text-xs text-neutral-500">{u.email}</td>
                  <td className="py-3 text-xs font-semibold">{u.role_display}</td>
                  <td className="py-3 text-neutral-500">{u.society_name || 'Global'}</td>
                  <td className="py-3"><StatusLabel status={u.is_active ? 'Active' : 'Inactive'} /></td>
                  <td className="py-3 text-right">
                    <button type="button" onClick={() => toggleUser(u.id)} className="inline-flex items-center gap-1 text-xs font-medium text-[#E8490F] hover:underline">
                      <Power className="w-3 h-3" /> {u.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create User Account">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs mb-1 text-neutral-500">Full Name *</label>
            <input className={inputCls} required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Email *</label>
              <input type="email" className={inputCls} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Phone *</label>
              <input className={inputCls} required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Role *</label>
              <select className={inputCls} value={form.role_name} onChange={(e) => setForm({ ...form, role_name: e.target.value })}>
                {user.role === 'super_admin' && <option value="society_admin">Society Admin</option>}
                <option value="resident">Resident</option>
                <option value="security_guard">Security Guard</option>
                <option value="staff">Staff</option>
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Temporary Password *</label>
              <input type="password" minLength={8} className={inputCls} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
          </div>
          {user.role === 'super_admin' && (
            <div>
              <label className="block text-xs mb-1 text-neutral-500">Assigned Society *</label>
              <select className={inputCls} value={form.society_id} onChange={(e) => setForm({ ...form, society_id: e.target.value })}>
                {societies.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-sm font-semibold">
            Create Account
          </button>
        </form>
      </Modal>
    </div>
  );
}

// 3. ROLES & PERMISSIONS MATRIX (Super Admin)
export function RolesPermissionsModule({ onToast }: { onToast: ToastFn }) {
  const [data, setData] = useState<{ roles: any[]; permissions: any[]; links: any[] } | null>(null);

  const load = () => {
    apiRequest<{ roles: any[]; permissions: any[]; links: any[] }>('/api/roles-permissions')
      .then(setData)
      .catch((e) => onToast('error', e.message));
  };

  useEffect(() => { load(); }, []);

  if (!data) return <TableSkeleton rows={6} />;

  const hasLink = (roleId: number, permId: number) =>
    data.links.some((l) => l.role_id === roleId && l.permission_id === permId);

  const toggle = async (roleId: number, permId: number) => {
    try {
      await apiRequest('/api/roles-permissions/toggle', { method: 'POST', body: { role_id: roleId, permission_id: permId } });
      load();
      onToast('success', 'Permission matrix updated');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  return (
    <div className={cardCls}>
      <div className="flex items-center gap-2 mb-5">
        <Shield className="w-4 h-4 text-[#E8490F]" />
        <h2 className="font-display text-base font-semibold">Role-Based Permission Matrix</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 text-left">
              <th className="py-2.5 font-medium">Permission</th>
              <th className="py-2.5 font-medium">Module</th>
              {data.roles.map((r) => (
                <th key={r.id} className="py-2.5 font-medium text-center">{r.display_name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.permissions.map((p) => (
              <tr key={p.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                <td className="py-2.5 font-mono font-medium">{p.code}</td>
                <td className="py-2.5 text-neutral-500">{p.module}</td>
                {data.roles.map((r) => {
                  const active = hasLink(r.id, p.id);
                  return (
                    <td key={r.id} className="py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => toggle(r.id, p.id)}
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-md border transition-colors ${
                          active
                            ? 'bg-[#E8490F] border-[#E8490F] text-white'
                            : 'border-neutral-300 dark:border-neutral-700 text-transparent hover:border-[#E8490F]'
                        }`}
                        aria-label={`Toggle ${p.code} for ${r.display_name}`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 4. AUDIT LOGS MODULE
export function AuditLogsModule({ search }: { search: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<any[]>('/api/audit-logs')
      .then(setRows)
      .finally(() => setLoading(false));
  }, []);

  const filtered = rows.filter((r) =>
    `${r.user_name} ${r.action} ${r.entity_type} ${r.details}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={cardCls}>
      <h2 className="font-display text-base font-semibold mb-4">System Audit Trail</h2>
      {loading ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState title="No audit logs matched" description="Recorded administrative and operational actions appear here." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 text-left">
                <th className="py-2.5 font-medium">Timestamp</th>
                <th className="py-2.5 font-medium">Actor</th>
                <th className="py-2.5 font-medium">Role</th>
                <th className="py-2.5 font-medium">Action</th>
                <th className="py-2.5 font-medium">Entity</th>
                <th className="py-2.5 font-medium">Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                  <td className="py-2.5 font-mono text-neutral-500 whitespace-nowrap">{a.created_at}</td>
                  <td className="py-2.5 font-medium">{a.user_name}</td>
                  <td className="py-2.5 text-neutral-500">{a.role_name}</td>
                  <td className="py-2.5 font-mono font-semibold text-[#E8490F]">{a.action}</td>
                  <td className="py-2.5 font-mono">{a.entity_type}</td>
                  <td className="py-2.5 text-neutral-600 dark:text-neutral-300">{a.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// 5. NOTIFICATIONS MODULE
export function NotificationsModule({ onToast }: { onToast: ToastFn }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    apiRequest<any[]>('/api/notifications')
      .then(setRows)
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const markRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    load();
  };

  const markAll = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    onToast('success', 'All notifications marked read');
    load();
  };

  return (
    <div className={cardCls}>
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#E8490F]" />
          <h2 className="font-display text-base font-semibold">Notifications Center</h2>
        </div>
        <button type="button" onClick={markAll} className="text-xs font-semibold text-[#E8490F] hover:underline">
          Mark All Read
        </button>
      </div>
      {loading ? <TableSkeleton /> : rows.length === 0 ? (
        <EmptyState title="No notifications" description="Alerts for billing, visitors, bookings, and tasks will appear here." />
      ) : (
        <div className="space-y-3">
          {rows.map((n) => (
            <div
              key={n.id}
              className={`p-4 rounded-lg border flex items-start justify-between gap-4 ${
                n.is_read
                  ? 'border-neutral-200 dark:border-neutral-800 opacity-75'
                  : 'border-[#E8490F]/50 bg-[#E8490F]/5'
              }`}
            >
              <div>
                <p className="text-sm font-semibold">{n.title}</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">{n.message}</p>
                <p className="text-[11px] font-mono text-neutral-400 mt-2">{n.created_at}</p>
              </div>
              {!n.is_read && (
                <button type="button" onClick={() => markRead(n.id)} className="text-xs font-medium text-[#E8490F] whitespace-nowrap">
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// 6. SETTINGS & PROFILE MODULE
export function SettingsProfileModule({
  user,
  theme,
  onToggleTheme,
  onToast,
}: {
  user: SessionUser;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onToast: ToastFn;
}) {
  const [fullName, setFullName] = useState(user.full_name);
  const [phone, setPhone] = useState(user.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    apiRequest<any>('/api/auth/me')
      .then((d) => {
        setFullName(d.full_name || '');
        setPhone(d.phone || '');
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: {
          full_name: fullName,
          phone,
          theme_preference: theme,
          ...(newPassword ? { current_password: currentPassword, new_password: newPassword } : {}),
        },
      });
      setCurrentPassword('');
      setNewPassword('');
      onToast('success', 'Profile and preferences saved');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form onSubmit={handleSave} className={`${cardCls} space-y-4`}>
        <h2 className="font-display text-base font-semibold">Account &amp; Security Settings</h2>
        <div>
          <label className="block text-xs text-neutral-500 mb-1">Full Name</label>
          <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-neutral-500 mb-1">Email (Read-Only)</label>
          <input className={`${inputCls} opacity-70`} disabled value={user.email} />
        </div>
        <div>
          <label className="block text-xs text-neutral-500 mb-1">Phone</label>
          <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
          <p className="text-xs font-semibold text-neutral-500">Change Password (Optional)</p>
          <input type="password" placeholder="Current password" className={inputCls} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          <input type="password" placeholder="New password (min 8 chars)" className={inputCls} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </div>
        <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-sm font-semibold">
          Save Profile
        </button>
      </form>

      <div className={`${cardCls} space-y-4 h-fit`}>
        <h2 className="font-display text-base font-semibold">Display Appearance</h2>
        <p className="text-xs text-neutral-500">Switch between Dark Mode and Light Mode. Your preference syncs across dashboards and charts.</p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => theme === 'dark' && onToggleTheme()}
            className={`flex-1 p-4 rounded-xl border text-left transition-colors ${
              theme === 'light' ? 'border-[#E8490F] bg-[#E8490F]/10' : 'border-neutral-200 dark:border-neutral-800'
            }`}
          >
            <Sun className="w-5 h-5 text-[#E8490F] mb-2" />
            <p className="text-sm font-semibold">Light Mode</p>
            <p className="text-xs text-neutral-500">Clean white &amp; warm neutral surfaces</p>
          </button>
          <button
            type="button"
            onClick={() => theme === 'light' && onToggleTheme()}
            className={`flex-1 p-4 rounded-xl border text-left transition-colors ${
              theme === 'dark' ? 'border-[#E8490F] bg-[#E8490F]/10' : 'border-neutral-200 dark:border-neutral-800'
            }`}
          >
            <Moon className="w-5 h-5 text-[#E8490F] mb-2" />
            <p className="text-sm font-semibold">Dark Mode</p>
            <p className="text-xs text-neutral-500">Signature charcoal &amp; obsidian contrast</p>
          </button>
        </div>
      </div>
    </div>
  );
}
