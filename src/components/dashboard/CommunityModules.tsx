import React, { useEffect, useState } from 'react';
import { Plus, Trash2, CheckCircle2, Car, Megaphone, GitBranch } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { SessionUser } from '../../lib/api.ts';
import { Modal, StatusLabel, EmptyState, TableSkeleton } from '../ui/Primitives.tsx';

type ToastFn = (type: 'success' | 'error' | 'info', text: string) => void;
const inputCls =
  'w-full px-3.5 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]';
const cardCls =
  'p-6 rounded-xl bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800';

// 1. PROPERTIES MODULE (Blocks, Streets, Properties, Ownership Assignment)
export function PropertiesModule({ user, search, onToast }: { user: SessionUser; search: string; onToast: ToastFn }) {
  const [properties, setProperties] = useState<any[]>([]);
  const [blocks, setBlocks] = useState<any[]>([]);
  const [streets, setStreets] = useState<any[]>([]);
  const [residents, setResidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [addModal, setAddModal] = useState(false);
  const [assignModal, setAssignModal] = useState<any | null>(null);
  const [blockModal, setBlockModal] = useState(false);
  const [form, setForm] = useState({ block_id: '', street_id: '', property_number: '', property_type: 'Apartment', floor_number: '1', area_sqft: '1250', bedrooms: '2', monthly_dues: '180' });
  const [assignForm, setAssignForm] = useState({ resident_id: '', ownership_type: 'Owner' });
  const [newBlockName, setNewBlockName] = useState('');

  const load = () => {
    setLoading(true);
    const calls: Promise<any>[] = [
      apiRequest('/api/properties'),
      apiRequest('/api/blocks'),
      apiRequest('/api/streets'),
    ];
    if (user.role === 'society_admin') calls.push(apiRequest('/api/residents'));
    Promise.all(calls)
      .then(([p, b, s, r]) => {
        setProperties(p);
        setBlocks(b);
        setStreets(s);
        if (r) setResidents(r);
      })
      .catch((e) => onToast('error', e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const createProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/properties', { method: 'POST', body: form });
      onToast('success', 'Property registered');
      setAddModal(false);
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const assignProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal) return;
    try {
      await apiRequest(`/api/properties/${assignModal.id}/assign`, { method: 'POST', body: assignForm });
      onToast('success', 'Property ownership assigned');
      setAssignModal(null);
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const createBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/blocks', { method: 'POST', body: { name: newBlockName, total_floors: 10 } });
      onToast('success', 'Block added');
      setNewBlockName('');
      setBlockModal(false);
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const filtered = properties.filter((p) =>
    `${p.property_number} ${p.block_name || ''} ${p.owner_name || ''} ${p.status}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={cardCls}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-base font-semibold">{user.role === 'resident' ? 'My Property Unit' : 'Properties, Blocks & Ownership'}</h2>
          <p className="text-xs text-neutral-500">{blocks.length} blocks · {streets.length} streets · {properties.length} properties</p>
        </div>
        {user.role === 'society_admin' && (
          <div className="flex gap-2">
            <button type="button" onClick={() => setBlockModal(true)} className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold">
              + Add Block
            </button>
            <button type="button" onClick={() => setAddModal(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-xs font-semibold">
              <Plus className="w-4 h-4" /> Register Property
            </button>
          </div>
        )}
      </div>

      {loading ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState title="No properties found" description="Register residential units or contact your Society Admin for unit assignment." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                <th className="py-2.5 font-medium">Unit No.</th>
                <th className="py-2.5 font-medium">Block / Street</th>
                <th className="py-2.5 font-medium">Type</th>
                <th className="py-2.5 font-medium text-right">Area (sq.ft)</th>
                <th className="py-2.5 font-medium text-right">Monthly Dues</th>
                {user.role === 'society_admin' && <th className="py-2.5 font-medium">Resident</th>}
                <th className="py-2.5 font-medium">Status</th>
                {user.role === 'society_admin' && <th className="py-2.5 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                  <td className="py-3 font-mono font-semibold text-[#E8490F]">{p.property_number}</td>
                  <td className="py-3 text-neutral-500">{p.block_name || '—'} · {p.street_name || '—'}</td>
                  <td className="py-3">{p.property_type} ({p.bedrooms} BHK)</td>
                  <td className="py-3 text-right font-mono tabular-nums">{p.area_sqft}</td>
                  <td className="py-3 text-right font-mono tabular-nums">${Number(p.monthly_dues).toFixed(2)}</td>
                  {user.role === 'society_admin' && <td className="py-3">{p.owner_name || 'Unassigned'}</td>}
                  <td className="py-3"><StatusLabel status={p.status} /></td>
                  {user.role === 'society_admin' && (
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setAssignForm({ resident_id: residents[0]?.id ? String(residents[0].id) : '', ownership_type: 'Owner' });
                          setAssignModal(p);
                        }}
                        className="text-xs font-semibold text-[#E8490F] hover:underline"
                      >
                        Assign Resident
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={addModal} onClose={() => setAddModal(false)} title="Register New Property">
        <form onSubmit={createProperty} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Unit Number *</label>
              <input className={inputCls} required placeholder="A-504" value={form.property_number} onChange={(e) => setForm({ ...form, property_number: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Type</label>
              <select className={inputCls} value={form.property_type} onChange={(e) => setForm({ ...form, property_type: e.target.value })}>
                <option>Apartment</option>
                <option>Garden Villa</option>
                <option>Penthouse</option>
                <option>Townhouse</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Block</label>
              <select className={inputCls} value={form.block_id} onChange={(e) => setForm({ ...form, block_id: e.target.value })}>
                <option value="">Select block</option>
                {blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Street</label>
              <select className={inputCls} value={form.street_id} onChange={(e) => setForm({ ...form, street_id: e.target.value })}>
                <option value="">Select street</option>
                {streets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Area (sq.ft)</label>
              <input type="number" className={inputCls} value={form.area_sqft} onChange={(e) => setForm({ ...form, area_sqft: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Bedrooms</label>
              <input type="number" className={inputCls} value={form.bedrooms} onChange={(e) => setForm({ ...form, bedrooms: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Monthly Dues ($)</label>
              <input type="number" className={inputCls} value={form.monthly_dues} onChange={(e) => setForm({ ...form, monthly_dues: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Register Property</button>
        </form>
      </Modal>

      <Modal open={!!assignModal} onClose={() => setAssignModal(null)} title={`Assign Unit ${assignModal?.property_number || ''}`}>
        <form onSubmit={assignProperty} className="space-y-4">
          <div>
            <label className="block text-xs text-neutral-500 mb-1">Select Resident *</label>
            <select className={inputCls} required value={assignForm.resident_id} onChange={(e) => setAssignForm({ ...assignForm, resident_id: e.target.value })}>
              <option value="">Choose resident...</option>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.full_name} ({r.resident_code})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1">Ownership Type</label>
            <select className={inputCls} value={assignForm.ownership_type} onChange={(e) => setAssignForm({ ...assignForm, ownership_type: e.target.value })}>
              <option value="Owner">Owner</option>
              <option value="Tenant">Tenant</option>
            </select>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Confirm Assignment</button>
        </form>
      </Modal>

      <Modal open={blockModal} onClose={() => setBlockModal(false)} title="Add Society Block">
        <form onSubmit={createBlock} className="space-y-4">
          <input className={inputCls} required placeholder="e.g. Tower C" value={newBlockName} onChange={(e) => setNewBlockName(e.target.value)} />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Save Block</button>
        </form>
      </Modal>
    </div>
  );
}

// 2. RESIDENTS MODULE (Society Admin)
export function ResidentsModule({ search, onToast }: { search: string; onToast: ToastFn }) {
  const [rows, setRows] = useState<any[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '', occupation: '', emergency_contact: '', property_id: '', ownership_type: 'Owner' });

  const load = () => {
    setLoading(true);
    Promise.all([apiRequest<any[]>('/api/residents'), apiRequest<any[]>('/api/properties')])
      .then(([r, p]) => { setRows(r); setProperties(p); })
      .catch((e) => onToast('error', e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/residents', { method: 'POST', body: form });
      onToast('success', 'Resident profile created');
      setModalOpen(false);
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const verify = async (id: number) => {
    await apiRequest(`/api/residents/${id}/verify`, { method: 'PATCH' });
    onToast('success', 'Resident verified');
    load();
  };

  const filtered = rows.filter((r) =>
    `${r.full_name} ${r.resident_code} ${r.property_number || ''} ${r.email}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={cardCls}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-base font-semibold">Resident Directory</h2>
          <p className="text-xs text-neutral-500">Manage verified homeowners, tenants, and property linkages</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Add Resident
        </button>
      </div>

      {loading ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState title="No residents found" description="Add residents or approve new public resident registrations." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                <th className="py-2.5 font-medium">Code</th>
                <th className="py-2.5 font-medium">Resident</th>
                <th className="py-2.5 font-medium">Unit</th>
                <th className="py-2.5 font-medium">Contact</th>
                <th className="py-2.5 font-medium text-right">Dues</th>
                <th className="py-2.5 font-medium">Status</th>
                <th className="py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                  <td className="py-3 font-mono text-xs text-[#E8490F]">{r.resident_code}</td>
                  <td className="py-3 font-medium">{r.full_name}</td>
                  <td className="py-3 font-mono">{r.property_number || 'Unassigned'}</td>
                  <td className="py-3 text-xs text-neutral-500">{r.phone} · {r.email}</td>
                  <td className="py-3 text-right font-mono tabular-nums">${Number(r.outstanding_dues || 0).toFixed(2)}</td>
                  <td className="py-3"><StatusLabel status={r.is_verified ? 'Active' : 'Pending Verification'} /></td>
                  <td className="py-3 text-right">
                    {!r.is_verified && (
                      <button type="button" onClick={() => verify(r.id)} className="text-xs font-semibold text-[#E8490F] hover:underline">
                        Verify
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Resident Profile">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Full Name *</label>
              <input className={inputCls} required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Phone *</label>
              <input className={inputCls} required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Email *</label>
              <input type="email" className={inputCls} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Password *</label>
              <input type="password" minLength={8} className={inputCls} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Assign Property Unit</label>
              <select className={inputCls} value={form.property_id} onChange={(e) => setForm({ ...form, property_id: e.target.value })}>
                <option value="">Assign later</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.property_number} ({p.status})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Occupation</label>
              <input className={inputCls} value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Create Resident</button>
        </form>
      </Modal>
    </div>
  );
}

// 3. FAMILY MEMBERS MODULE (Resident)
export function FamilyModule({ onToast }: { onToast: ToastFn }) {
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState({ full_name: '', relationship: 'Spouse', age: '', phone: '' });

  const load = () => apiRequest<any[]>('/api/family-members').then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);

  const addMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/family-members', { method: 'POST', body: form });
      onToast('success', 'Family member added');
      setForm({ full_name: '', relationship: 'Spouse', age: '', phone: '' });
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  };

  const remove = async (id: number) => {
    await apiRequest(`/api/family-members/${id}`, { method: 'DELETE' });
    onToast('info', 'Family member removed');
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={addMember} className={`${cardCls} lg:col-span-4 space-y-3.5 h-fit`}>
        <h2 className="font-display text-base font-semibold">Add Family Member</h2>
        <input className={inputCls} required placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        <select className={inputCls} value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })}>
          <option>Spouse</option>
          <option>Child</option>
          <option>Parent</option>
          <option>Sibling</option>
        </select>
        <div className="grid grid-cols-2 gap-3">
          <input type="number" className={inputCls} placeholder="Age" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
          <input className={inputCls} placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Add Member</button>
      </form>

      <div className={`${cardCls} lg:col-span-8`}>
        <h2 className="font-display text-base font-semibold mb-4">Registered Household Members</h2>
        {rows.length === 0 ? (
          <EmptyState title="No family members added" description="Register household members for security pass access and emergency records." />
        ) : (
          <div className="space-y-2.5">
            {rows.map((m) => (
              <div key={m.id} className="flex items-center justify-between p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
                <div>
                  <p className="text-sm font-semibold">{m.full_name}</p>
                  <p className="text-xs text-neutral-500">{m.relationship} {m.age ? `· Age ${m.age}` : ''} {m.phone ? `· ${m.phone}` : ''}</p>
                </div>
                <button type="button" onClick={() => remove(m.id)} className="p-1.5 text-neutral-400 hover:text-rose-500" aria-label="Remove member">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// 4. PARKING & VEHICLES MODULE
export function ParkingVehiclesModule({ user, onToast }: { user: SessionUser; onToast: ToastFn }) {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [slots, setSlots] = useState<any[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [vehForm, setVehForm] = useState({ vehicle_type: 'Sedan', make_model: '', plate_number: '', color: 'Black' });
  const [slotCode, setSlotCode] = useState('');
  const [allocForm, setAllocForm] = useState({ parking_slot_id: '', property_id: '', vehicle_id: '' });

  const load = () => {
    Promise.all([
      apiRequest<any[]>('/api/vehicles'),
      apiRequest<any[]>('/api/parking'),
      user.role === 'society_admin' ? apiRequest<any[]>('/api/properties') : Promise.resolve([]),
    ]).then(([v, s, p]) => { setVehicles(v); setSlots(s); setProperties(p); });
  };
  useEffect(() => { load(); }, []);

  const addVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/vehicles', { method: 'POST', body: vehForm });
      onToast('success', 'Vehicle registered');
      setVehForm({ vehicle_type: 'Sedan', make_model: '', plate_number: '', color: 'Black' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const addSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/parking/slots', { method: 'POST', body: { slot_code: slotCode, slot_type: 'Covered' } });
      onToast('success', 'Parking slot created');
      setSlotCode('');
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const allocate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/parking/allocate', { method: 'POST', body: allocForm });
      onToast('success', 'Parking slot allocated');
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const release = async (allocId: number) => {
    await apiRequest(`/api/parking/release/${allocId}`, { method: 'POST' });
    onToast('info', 'Parking slot released');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={`${cardCls} lg:col-span-5 space-y-4`}>
          <h2 className="font-display text-base font-semibold flex items-center gap-2">
            <Car className="w-4 h-4 text-[#E8490F]" />
            {user.role === 'resident' ? 'Register My Vehicle' : 'Allocate Parking Slot'}
          </h2>
          {user.role === 'resident' ? (
            <form onSubmit={addVehicle} className="space-y-3">
              <select className={inputCls} value={vehForm.vehicle_type} onChange={(e) => setVehForm({ ...vehForm, vehicle_type: e.target.value })}>
                <option>Sedan</option><option>SUV</option><option>Hatchback</option><option>Motorcycle</option><option>EV</option>
              </select>
              <input className={inputCls} required placeholder="Make & Model (e.g. Tesla Model 3)" value={vehForm.make_model} onChange={(e) => setVehForm({ ...vehForm, make_model: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <input className={inputCls} required placeholder="Plate Number" value={vehForm.plate_number} onChange={(e) => setVehForm({ ...vehForm, plate_number: e.target.value })} />
                <input className={inputCls} placeholder="Color" value={vehForm.color} onChange={(e) => setVehForm({ ...vehForm, color: e.target.value })} />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Register Vehicle</button>
            </form>
          ) : (
            <div className="space-y-5">
              <form onSubmit={allocate} className="space-y-3">
                <select className={inputCls} required value={allocForm.parking_slot_id} onChange={(e) => setAllocForm({ ...allocForm, parking_slot_id: e.target.value })}>
                  <option value="">Select available slot...</option>
                  {slots.filter((s) => !s.is_occupied).map((s) => <option key={s.id} value={s.id}>{s.slot_code} ({s.slot_type})</option>)}
                </select>
                <select className={inputCls} required value={allocForm.property_id} onChange={(e) => setAllocForm({ ...allocForm, property_id: e.target.value })}>
                  <option value="">Select property...</option>
                  {properties.map((p) => <option key={p.id} value={p.id}>{p.property_number}</option>)}
                </select>
                <select className={inputCls} value={allocForm.vehicle_id} onChange={(e) => setAllocForm({ ...allocForm, vehicle_id: e.target.value })}>
                  <option value="">Optional vehicle...</option>
                  {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate_number} — {v.make_model}</option>)}
                </select>
                <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Allocate Slot</button>
              </form>
              <form onSubmit={addSlot} className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex gap-2">
                <input className={inputCls} required placeholder="New slot code (e.g. P-B08)" value={slotCode} onChange={(e) => setSlotCode(e.target.value)} />
                <button type="submit" className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold whitespace-nowrap">+ Slot</button>
              </form>
            </div>
          )}
        </div>

        <div className={`${cardCls} lg:col-span-7`}>
          <h2 className="font-display text-base font-semibold mb-4">Registered Vehicles &amp; Parking Slots</h2>
          <div className="space-y-2.5 mb-6">
            {vehicles.map((v) => (
              <div key={v.id} className="flex items-center justify-between p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-sm">
                <div>
                  <span className="font-mono font-semibold text-[#E8490F]">{v.plate_number}</span>
                  <span className="ml-2 font-medium">{v.make_model}</span>
                  <span className="text-xs text-neutral-500 ml-2">({v.vehicle_type} · {v.color})</span>
                </div>
                <span className="font-mono text-xs text-neutral-500">{v.slot_code ? `Slot ${v.slot_code}` : 'Unassigned'}</span>
              </div>
            ))}
          </div>

          {user.role === 'society_admin' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-neutral-200 dark:border-neutral-800">
              {slots.map((s) => (
                <div key={s.id} className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-mono font-semibold">{s.slot_code} · {s.slot_type}</p>
                    <p className="text-neutral-500">{s.is_occupied ? `Unit ${s.property_number} (${s.plate_number || 'Reserved'})` : 'Available'}</p>
                  </div>
                  {s.is_occupied ? (
                    <button type="button" onClick={() => release(s.allocation_id)} className="text-rose-500 font-semibold hover:underline">Release</button>
                  ) : (
                    <StatusLabel status="Available" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// 5. NOTICES MODULE
export function NoticesModule({ user, onToast }: { user: SessionUser; onToast: ToastFn }) {
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState({ title: '', content: '', target_audience: 'All', priority: 'Normal', expiry_date: '' });

  const load = () => apiRequest<any[]>('/api/notices').then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/notices', { method: 'POST', body: form });
      onToast('success', 'Notice published to society');
      setForm({ title: '', content: '', target_audience: 'All', priority: 'Normal', expiry_date: '' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const markRead = async (id: number) => {
    await apiRequest(`/api/notices/${id}/read`, { method: 'PATCH' });
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {user.role === 'society_admin' && (
        <form onSubmit={publish} className={`${cardCls} lg:col-span-5 space-y-3.5 h-fit`}>
          <h2 className="font-display text-base font-semibold flex items-center gap-2"><Megaphone className="w-4 h-4 text-[#E8490F]" /> Publish Notice</h2>
          <input className={inputCls} required placeholder="Notice Headline" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea rows={4} className={inputCls} required placeholder="Announcement details..." value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <select className={inputCls} value={form.target_audience} onChange={(e) => setForm({ ...form, target_audience: e.target.value })}>
              <option>All</option><option>Residents</option><option>Security</option><option>Staff</option>
            </select>
            <select className={inputCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option>Normal</option><option>High</option>
            </select>
          </div>
          <input type="date" className={inputCls} value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Publish Notice</button>
        </form>
      )}
      <div className={`${cardCls} ${user.role === 'society_admin' ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
        <h2 className="font-display text-base font-semibold mb-2">Society Notice Board</h2>
        {rows.map((n) => {
          const readers = JSON.parse(n.read_by_json || '[]') as number[];
          const isRead = readers.includes(user.id);
          return (
            <div key={n.id} className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{n.title}</h3>
                <StatusLabel status={n.priority} />
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">{n.content}</p>
              <div className="flex items-center justify-between pt-2 text-[11px] text-neutral-500">
                <span>Audience: {n.target_audience} · By {n.published_by_name} · {readers.length} read</span>
                {!isRead && (
                  <button type="button" onClick={() => markRead(n.id)} className="text-[#E8490F] font-semibold hover:underline">
                    Acknowledge Read
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 6. SOP WORKFLOWS MODULE (Society Admin)
export function WorkflowsModule({ onToast }: { onToast: ToastFn }) {
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [form, setForm] = useState({ title: '', category: 'Compliance', description: '', step1: 'Initial Inspection', step2: 'Supervisor Approval' });

  const load = () => apiRequest<any[]>('/api/workflows').then(setWorkflows).catch(() => {});
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/workflows', {
        method: 'POST',
        body: {
          title: form.title,
          category: form.category,
          description: form.description,
          steps: [
            { title: form.step1, assigned_role: 'staff', requires_approval: true },
            { title: form.step2, assigned_role: 'society_admin', requires_approval: true },
          ],
        },
      });
      onToast('success', 'SOP workflow launched');
      setForm({ title: '', category: 'Compliance', description: '', step1: 'Initial Inspection', step2: 'Supervisor Approval' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const completeStep = async (stepId: number) => {
    await apiRequest(`/api/workflows/steps/${stepId}`, { method: 'PATCH', body: { status: 'Completed' } });
    onToast('success', 'Workflow step completed');
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={create} className={`${cardCls} lg:col-span-4 space-y-3.5 h-fit`}>
        <h2 className="font-display text-base font-semibold flex items-center gap-2"><GitBranch className="w-4 h-4 text-[#E8490F]" /> Create SOP Workflow</h2>
        <input className={inputCls} required placeholder="Workflow Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          <option>Compliance</option><option>Onboarding</option><option>Safety</option><option>Maintenance</option>
        </select>
        <textarea rows={3} className={inputCls} required placeholder="Purpose & guidelines" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <input className={inputCls} required placeholder="Step 1" value={form.step1} onChange={(e) => setForm({ ...form, step1: e.target.value })} />
        <input className={inputCls} required placeholder="Step 2" value={form.step2} onChange={(e) => setForm({ ...form, step2: e.target.value })} />
        <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Launch Workflow</button>
      </form>

      <div className={`${cardCls} lg:col-span-8 space-y-4`}>
        <h2 className="font-display text-base font-semibold">Active &amp; Completed SOP Workflows</h2>
        {workflows.map((wf) => {
          const completed = (wf.steps || []).filter((s: any) => s.status === 'Completed').length;
          const total = (wf.steps || []).length || 1;
          const pct = Math.round((completed / total) * 100);
          return (
            <div key={wf.id} className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">{wf.title}</h3>
                  <p className="text-xs text-neutral-500">{wf.category} · {wf.description}</p>
                </div>
                <StatusLabel status={wf.status} />
              </div>
              <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                <div className="h-full bg-[#E8490F] transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
              <div className="space-y-2">
                {(wf.steps || []).map((st: any) => (
                  <div key={st.id} className="flex items-center justify-between text-xs py-1.5 border-b border-neutral-100 dark:border-neutral-800/60 last:border-0">
                    <span>{st.step_order}. {st.title} <span className="text-neutral-500">({st.assigned_role})</span></span>
                    {st.status === 'Completed' ? (
                      <span className="text-emerald-500 inline-flex items-center gap-1 font-medium"><CheckCircle2 className="w-3.5 h-3.5" /> Done</span>
                    ) : (
                      <button type="button" onClick={() => completeStep(st.id)} className="text-[#E8490F] font-semibold hover:underline">
                        Approve / Complete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
