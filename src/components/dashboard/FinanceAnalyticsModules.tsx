import React, { useEffect, useState } from 'react';
import { Plus, FileDown, CreditCard, Printer, CalendarClock, TrendingDown, BarChart3, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { SessionUser } from '../../lib/api.ts';
import { downloadCsv, downloadInvoicePdf, downloadReceiptPdf, downloadAnalyticsPdf } from '../../lib/exports.ts';
import { Modal, StatusLabel, EmptyState, TableSkeleton, AnimatedCounter } from '../ui/Primitives.tsx';
import { ChartCanvas } from '../ui/ChartCanvas.tsx';

type ToastFn = (type: 'success' | 'error' | 'info', text: string) => void;
const inputCls =
  'w-full px-3.5 py-2 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]';
const cardCls =
  'p-6 rounded-xl bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800';

// 1. BILLING & INVOICES MODULE
export function BillingInvoicesModule({ user, search, onToast }: { user: SessionUser; search: string; onToast: ToastFn }) {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [residents, setResidents] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    resident_id: '',
    billing_month: new Date().toISOString().slice(0, 7),
    due_date: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    late_fee: '0',
    description: 'Monthly Society Maintenance',
    unit_price: '180',
    notes: '',
  });

  const load = () => {
    setLoading(true);
    Promise.all([
      apiRequest<any[]>('/api/invoices'),
      apiRequest<any[]>('/api/billing/categories'),
      user.role === 'society_admin' ? apiRequest<any[]>('/api/residents') : Promise.resolve([]),
    ])
      .then(([inv, cats, res]) => {
        setInvoices(inv);
        setCategories(cats);
        setResidents(res);
        if (res.length > 0 && !form.resident_id) setForm((f) => ({ ...f, resident_id: String(res[0].id) }));
      })
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const generateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiRequest<{ invoice_number: string }>('/api/invoices', {
        method: 'POST',
        body: {
          resident_id: Number(form.resident_id),
          billing_month: form.billing_month,
          due_date: form.due_date,
          late_fee: Number(form.late_fee || 0),
          notes: form.notes,
          items: [{ description: form.description, quantity: 1, unit_price: Number(form.unit_price) }],
        },
      });
      onToast('success', `Generated invoice ${r.invoice_number}`);
      setModalOpen(false);
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const filtered = invoices.filter((i) =>
    `${i.invoice_number} ${i.resident_name} ${i.property_number} ${i.status}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={cardCls}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-base font-semibold">{user.role === 'resident' ? 'My Maintenance Invoices' : 'Billing & Invoices'}</h2>
          <p className="text-xs text-neutral-500">{categories.length} billing categories configured</p>
        </div>
        {user.role === 'society_admin' && (
          <button type="button" onClick={() => setModalOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-xs font-semibold">
            <Plus className="w-4 h-4" /> Generate Invoice
          </button>
        )}
      </div>

      {loading ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState title="No invoices found" description="Generated monthly maintenance and utility invoices appear here." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                <th className="py-2.5 font-medium">Invoice #</th>
                <th className="py-2.5 font-medium">Resident / Unit</th>
                <th className="py-2.5 font-medium">Month</th>
                <th className="py-2.5 font-medium">Due Date</th>
                <th className="py-2.5 font-medium text-right">Total</th>
                <th className="py-2.5 font-medium text-right">Balance</th>
                <th className="py-2.5 font-medium">Status</th>
                <th className="py-2.5 font-medium text-right">PDF</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => {
                const bal = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                return (
                  <tr key={inv.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                    <td className="py-3 font-mono text-xs font-semibold text-[#E8490F]">{inv.invoice_number}</td>
                    <td className="py-3">{inv.resident_name} <span className="font-mono text-xs text-neutral-500">({inv.property_number})</span></td>
                    <td className="py-3 font-mono text-xs">{inv.billing_month}</td>
                    <td className="py-3 font-mono text-xs">{inv.due_date}</td>
                    <td className="py-3 text-right font-mono tabular-nums">${Number(inv.total_amount).toFixed(2)}</td>
                    <td className="py-3 text-right font-mono tabular-nums font-semibold">${bal.toFixed(2)}</td>
                    <td className="py-3"><StatusLabel status={inv.status} /></td>
                    <td className="py-3 text-right">
                      <button type="button" onClick={() => downloadInvoicePdf(inv)} className="inline-flex items-center gap-1 text-xs font-semibold text-[#E8490F] hover:underline">
                        <FileDown className="w-3.5 h-3.5" /> PDF
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Generate Society Invoice">
        <form onSubmit={generateInvoice} className="space-y-3.5">
          <div>
            <label className="block text-xs text-neutral-500 mb-1">Resident *</label>
            <select className={inputCls} required value={form.resident_id} onChange={(e) => setForm({ ...form, resident_id: e.target.value })}>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.full_name} — Unit {r.property_number || 'None'}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Billing Month</label>
              <input type="month" className={inputCls} required value={form.billing_month} onChange={(e) => setForm({ ...form, billing_month: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Due Date</label>
              <input type="date" className={inputCls} required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Line Item Description</label>
              <input className={inputCls} required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Amount ($)</label>
              <input type="number" step="0.01" className={inputCls} required value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs text-neutral-500 mb-1">Late Fee ($)</label>
            <input type="number" step="0.01" className={inputCls} value={form.late_fee} onChange={(e) => setForm({ ...form, late_fee: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Issue Invoice</button>
        </form>
      </Modal>
    </div>
  );
}

// 2. POS PAYMENT COLLECTION MODULE (Database-backed counter workflow)
export function PosCollectionModule({ onToast, onNavigate }: { onToast: ToastFn; onNavigate: (tab: string) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [selectedResident, setSelectedResident] = useState<any | null>(null);
  const [selectedInvoices, setSelectedInvoices] = useState<number[]>([]);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'Cash' | 'Bank Transfer (Verified)'>('Cash');
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => `pos-${Date.now()}`);
  const [confirmation, setConfirmation] = useState<any | null>(null);
  const [processing, setProcessing] = useState(false);

  const searchResidents = async (q = query) => {
    const rows = await apiRequest<any[]>(`/api/pos/search-resident?q=${encodeURIComponent(q)}`);
    setResults(rows);
  };

  useEffect(() => { searchResidents(''); }, []);

  const chooseResident = (r: any) => {
    setSelectedResident(r);
    setConfirmation(null);
    const ids = (r.outstanding_invoices || []).map((i: any) => i.id);
    setSelectedInvoices(ids);
    const total = (r.outstanding_invoices || []).reduce((acc: number, i: any) => acc + (i.total_amount - i.paid_amount), 0);
    setAmount(total > 0 ? total.toFixed(2) : '');
    setIdempotencyKey(`pos-${Date.now()}-${r.resident_id}`);
  };

  const toggleInvoice = (inv: any) => {
    const next = selectedInvoices.includes(inv.id)
      ? selectedInvoices.filter((id) => id !== inv.id)
      : [...selectedInvoices, inv.id];
    setSelectedInvoices(next);
    const sum = (selectedResident?.outstanding_invoices || [])
      .filter((i: any) => next.includes(i.id))
      .reduce((acc: number, i: any) => acc + (i.total_amount - i.paid_amount), 0);
    setAmount(sum > 0 ? sum.toFixed(2) : '');
  };

  const collectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResident || selectedInvoices.length === 0) {
      onToast('error', 'Select at least one outstanding invoice');
      return;
    }
    setProcessing(true);
    try {
      const res = await apiRequest<any>('/api/pos/collect', {
        method: 'POST',
        body: {
          resident_id: selectedResident.resident_id,
          invoice_ids: selectedInvoices,
          amount: Number(amount),
          payment_method: method,
          idempotency_key: idempotencyKey,
          notes,
        },
      });
      setConfirmation(res);
      onToast('success', `Payment settled (${res.transaction_code}). Receipt issued!`);
      await searchResidents(query);
      const updated = (await apiRequest<any[]>(`/api/pos/search-resident?q=${encodeURIComponent(selectedResident.resident_code)}`)).find(
        (x) => x.resident_id === selectedResident.resident_id
      );
      if (updated) {
        setSelectedResident(updated);
        setSelectedInvoices([]);
        setAmount('');
      }
      setIdempotencyKey(`pos-${Date.now()}`);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Search Resident */}
      <div className={`${cardCls} lg:col-span-5 space-y-4`}>
        <h2 className="font-display text-base font-semibold flex items-center gap-2"><CreditCard className="w-4 h-4 text-[#E8490F]" /> POS Counter — Find Resident</h2>
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder="Name, Resident ID, or Unit (e.g. A-402)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              searchResidents(e.target.value);
            }}
          />
        </div>
        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {results.map((r) => {
            const due = (r.outstanding_invoices || []).reduce((acc: number, i: any) => acc + (i.total_amount - i.paid_amount), 0);
            const active = selectedResident?.resident_id === r.resident_id;
            return (
              <button
                key={r.resident_id}
                type="button"
                onClick={() => chooseResident(r)}
                className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                  active ? 'border-[#E8490F] bg-[#E8490F]/10' : 'border-neutral-200 dark:border-neutral-800 hover:border-[#E8490F]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{r.full_name}</span>
                  <span className="font-mono text-xs text-[#E8490F]">Unit {r.property_number || '—'}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-neutral-500 mt-1">
                  <span>{r.resident_code}</span>
                  <span className="font-mono font-semibold text-amber-500">Due: ${due.toFixed(2)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Checkout Panel */}
      <div className={`${cardCls} lg:col-span-7 space-y-5`}>
        {confirmation && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-emerald-500 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> POS Payment Settled ({confirmation.transaction_code})
              </span>
              <button type="button" onClick={() => onNavigate('receipts')} className="text-xs font-semibold text-[#E8490F] hover:underline">
                View &amp; Print Receipts
              </button>
            </div>
            <p className="text-xs text-neutral-400">
              Collected ${Number(confirmation.total_paid).toFixed(2)} · Generated receipt(s): {(confirmation.receipts || []).map((rc: any) => rc.receipt_number).join(', ')}
            </p>
          </div>
        )}

        {!selectedResident ? (
          <EmptyState title="Select a resident on the left" description="Choose a resident to view unpaid invoices and collect Cash or Verified Bank Transfer payments." />
        ) : (
          <form onSubmit={collectPayment} className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <h3 className="font-display text-base font-semibold">{selectedResident.full_name}</h3>
                <p className="text-xs text-neutral-500">{selectedResident.resident_code} · Unit {selectedResident.property_number || 'Unassigned'}</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-neutral-500">Select Outstanding Invoices</p>
              {(selectedResident.outstanding_invoices || []).length === 0 ? (
                <p className="text-xs text-emerald-500">All invoices are settled for this resident.</p>
              ) : (
                (selectedResident.outstanding_invoices || []).map((inv: any) => {
                  const bal = inv.total_amount - inv.paid_amount;
                  const checked = selectedInvoices.includes(inv.id);
                  return (
                    <label
                      key={inv.id}
                      className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer ${
                        checked ? 'border-[#E8490F] bg-[#E8490F]/5' : 'border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-sm">
                        <input type="checkbox" checked={checked} onChange={() => toggleInvoice(inv)} className="accent-[#E8490F]" />
                        <span className="font-mono text-xs">{inv.invoice_number}</span>
                        <span className="text-xs text-neutral-500">({inv.billing_month})</span>
                      </span>
                      <span className="font-mono font-semibold text-sm">${bal.toFixed(2)}</span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Payment Amount ($) *</label>
                <input type="number" step="0.01" min="0.01" required className={`${inputCls} font-mono font-semibold`} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Payment Method *</label>
                <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value as 'Cash' | 'Bank Transfer (Verified)')}>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer (Verified)">Bank Transfer (Verified)</option>
                </select>
              </div>
            </div>
            <input className={inputCls} placeholder="Reference / Verification Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <button
              type="submit"
              disabled={processing || selectedInvoices.length === 0}
              className="w-full py-3 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] disabled:opacity-50 text-white text-sm font-semibold"
            >
              {processing ? 'Processing Transaction...' : 'Confirm Payment & Issue Receipt'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// 3. PAYMENTS & AUTOMATIC RECEIPTS MODULE
export function PaymentsReceiptsModule({ view, search }: { view: 'payments' | 'receipts'; search: string }) {
  const [payments, setPayments] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<any | null>(null);

  useEffect(() => {
    apiRequest<any[]>('/api/payments').then(setPayments).catch(() => {});
    apiRequest<any[]>('/api/receipts').then(setReceipts).catch(() => {});
  }, [view]);

  if (view === 'payments') {
    const filtered = payments.filter((p) => `${p.payment_reference} ${p.invoice_number} ${p.resident_name || ''}`.toLowerCase().includes(search.toLowerCase()));
    return (
      <div className={cardCls}>
        <h2 className="font-display text-base font-semibold mb-4">Payment Ledger</h2>
        {filtered.length === 0 ? (
          <EmptyState title="No payment records" description="Completed maintenance payments appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                  <th className="py-2.5 font-medium">Reference</th>
                  <th className="py-2.5 font-medium">Invoice</th>
                  <th className="py-2.5 font-medium">Receipt</th>
                  <th className="py-2.5 font-medium">Method</th>
                  <th className="py-2.5 font-medium">Date</th>
                  <th className="py-2.5 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                    <td className="py-3 font-mono text-xs font-semibold">{p.payment_reference}</td>
                    <td className="py-3 font-mono text-xs">{p.invoice_number}</td>
                    <td className="py-3 font-mono text-xs text-[#E8490F]">{p.receipt_number || '—'}</td>
                    <td className="py-3">{p.payment_method}</td>
                    <td className="py-3 font-mono text-xs text-neutral-500">{p.payment_date}</td>
                    <td className="py-3 text-right font-mono tabular-nums font-semibold text-emerald-500">${Number(p.amount).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  const filteredRcp = receipts.filter((r) => `${r.receipt_number} ${r.invoice_number} ${r.resident_name}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className={cardCls}>
      <h2 className="font-display text-base font-semibold mb-4">Official Payment Receipts</h2>
      {filteredRcp.length === 0 ? (
        <EmptyState title="No receipts generated" description="Receipts are generated automatically whenever an invoice payment is recorded." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                <th className="py-2.5 font-medium">Receipt #</th>
                <th className="py-2.5 font-medium">Resident / Unit</th>
                <th className="py-2.5 font-medium">Invoice</th>
                <th className="py-2.5 font-medium">Method</th>
                <th className="py-2.5 font-medium text-right">Amount</th>
                <th className="py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRcp.map((r) => (
                <tr key={r.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                  <td className="py-3 font-mono text-xs font-semibold text-[#E8490F]">{r.receipt_number}</td>
                  <td className="py-3">{r.resident_name} ({r.property_number})</td>
                  <td className="py-3 font-mono text-xs">{r.invoice_number}</td>
                  <td className="py-3">{r.payment_method}</td>
                  <td className="py-3 text-right font-mono tabular-nums font-semibold">${Number(r.amount).toFixed(2)}</td>
                  <td className="py-3 text-right space-x-3">
                    <button type="button" onClick={() => setActiveReceipt(r)} className="text-xs font-medium hover:underline">Preview</button>
                    <button type="button" onClick={() => downloadReceiptPdf(r)} className="inline-flex items-center gap-1 text-xs font-semibold text-[#E8490F] hover:underline">
                      <FileDown className="w-3.5 h-3.5" /> PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!activeReceipt} onClose={() => setActiveReceipt(null)} title="Official Payment Receipt">
        {activeReceipt && (
          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 space-y-1.5">
              <p className="font-display font-bold text-base">{activeReceipt.society_name}</p>
              <p className="text-xs text-neutral-500">{activeReceipt.society_address}</p>
              <p className="font-mono text-xs text-[#E8490F] pt-1">Receipt: {activeReceipt.receipt_number}</p>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-neutral-500">Resident</span><span className="font-semibold">{activeReceipt.resident_name} ({activeReceipt.resident_code})</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Unit</span><span className="font-mono">{activeReceipt.property_number}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Invoice</span><span className="font-mono">{activeReceipt.invoice_number}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Method</span><span>{activeReceipt.payment_method}</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">Issued At</span><span className="font-mono">{activeReceipt.issued_at}</span></div>
              <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800 text-sm font-bold">
                <span>Amount Paid</span><span className="font-mono text-emerald-500">${Number(activeReceipt.amount).toFixed(2)}</span>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => downloadReceiptPdf(activeReceipt)} className="flex-1 py-2.5 rounded-lg bg-[#E8490F] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                <FileDown className="w-4 h-4" /> Download PDF
              </button>
              <button type="button" onClick={() => window.print()} className="px-4 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5">
                <Printer className="w-4 h-4" /> Print
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// 4. FACILITIES & BOOKINGS MODULE
export function FacilitiesModule({ user, onToast }: { user: SessionUser; onToast: ToastFn }) {
  const [data, setData] = useState<{ facilities: any[]; bookings: any[] }>({ facilities: [], bookings: [] });
  const [bookForm, setBookForm] = useState({ facility_id: '', booking_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10), start_time: '17:00', end_time: '19:00', purpose: '' });
  const [facForm, setFacForm] = useState({ name: '', description: '', capacity: '30', hourly_rate: '25' });

  const load = () => {
    apiRequest<{ facilities: any[]; bookings: any[] }>('/api/facilities').then((d) => {
      setData(d);
      if (d.facilities.length > 0 && !bookForm.facility_id) setBookForm((b) => ({ ...b, facility_id: String(d.facilities[0].id) }));
    });
  };
  useEffect(() => { load(); }, []);

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiRequest<{ total_fee: number }>('/api/facilities/bookings', { method: 'POST', body: bookForm });
      onToast('success', `Booking request submitted (Fee: $${r.total_fee.toFixed(2)})`);
      setBookForm({ ...bookForm, purpose: '' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const addFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/facilities', { method: 'POST', body: facForm });
      onToast('success', 'Facility added');
      setFacForm({ name: '', description: '', capacity: '30', hourly_rate: '25' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const review = async (id: number, status: 'Approved' | 'Rejected') => {
    await apiRequest(`/api/facilities/bookings/${id}`, { method: 'PATCH', body: { status } });
    onToast('success', `Booking ${status.toLowerCase()}`);
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className={`${cardCls} lg:col-span-5 space-y-5 h-fit`}>
        {user.role === 'resident' ? (
          <form onSubmit={submitBooking} className="space-y-3.5">
            <h2 className="font-display text-base font-semibold flex items-center gap-2"><CalendarClock className="w-4 h-4 text-[#E8490F]" /> Book a Facility</h2>
            <select className={inputCls} value={bookForm.facility_id} onChange={(e) => setBookForm({ ...bookForm, facility_id: e.target.value })}>
              {data.facilities.map((f) => <option key={f.id} value={f.id}>{f.name} (${f.hourly_rate}/hr)</option>)}
            </select>
            <input type="date" className={inputCls} required value={bookForm.booking_date} onChange={(e) => setBookForm({ ...bookForm, booking_date: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <input type="time" className={inputCls} required value={bookForm.start_time} onChange={(e) => setBookForm({ ...bookForm, start_time: e.target.value })} />
              <input type="time" className={inputCls} required value={bookForm.end_time} onChange={(e) => setBookForm({ ...bookForm, end_time: e.target.value })} />
            </div>
            <input className={inputCls} required placeholder="Purpose of booking" value={bookForm.purpose} onChange={(e) => setBookForm({ ...bookForm, purpose: e.target.value })} />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Submit Booking Request</button>
          </form>
        ) : (
          <form onSubmit={addFacility} className="space-y-3.5">
            <h2 className="font-display text-base font-semibold">Add Society Facility</h2>
            <input className={inputCls} required placeholder="Facility Name" value={facForm.name} onChange={(e) => setFacForm({ ...facForm, name: e.target.value })} />
            <textarea rows={2} className={inputCls} required placeholder="Description" value={facForm.description} onChange={(e) => setFacForm({ ...facForm, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" className={inputCls} placeholder="Capacity" value={facForm.capacity} onChange={(e) => setFacForm({ ...facForm, capacity: e.target.value })} />
              <input type="number" className={inputCls} placeholder="Hourly Rate ($)" value={facForm.hourly_rate} onChange={(e) => setFacForm({ ...facForm, hourly_rate: e.target.value })} />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Add Amenity</button>
          </form>
        )}

        <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
          <p className="text-xs font-semibold text-neutral-500">Available Amenities</p>
          {data.facilities.map((f) => (
            <div key={f.id} className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs">
              <div className="flex justify-between font-semibold">
                <span>{f.name}</span>
                <span className="font-mono text-[#E8490F]">${f.hourly_rate}/hr</span>
              </div>
              <p className="text-neutral-500 mt-1">{f.description} (Max {f.capacity})</p>
            </div>
          ))}
        </div>
      </div>

      <div className={`${cardCls} lg:col-span-7 space-y-3`}>
        <h2 className="font-display text-base font-semibold">Facility Booking Schedule</h2>
        {data.bookings.length === 0 ? (
          <EmptyState title="No bookings yet" description="Amenity reservation requests with overlap conflict protection appear here." />
        ) : (
          data.bookings.map((b) => (
            <div key={b.id} className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">{b.facility_name} — {b.purpose}</p>
                <p className="text-xs font-mono text-neutral-500 mt-1">{b.booking_date} · {b.start_time}–{b.end_time} · ${Number(b.total_fee).toFixed(2)}</p>
                {b.resident_name && <p className="text-xs text-neutral-400">Resident: {b.resident_name} ({b.property_number})</p>}
              </div>
              <div className="text-right space-y-1.5">
                <StatusLabel status={b.status} />
                {user.role === 'society_admin' && b.status === 'Pending' && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => review(b.id, 'Approved')} className="text-xs font-semibold text-emerald-500 hover:underline">Approve</button>
                    <button type="button" onClick={() => review(b.id, 'Rejected')} className="text-xs font-semibold text-rose-500 hover:underline">Reject</button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// 5. SOCIETY EXPENSES MODULE
export function ExpensesModule({ onToast }: { onToast: ToastFn }) {
  const [rows, setRows] = useState<any[]>([]);
  const [monthFilter, setMonthFilter] = useState('');
  const [form, setForm] = useState({ category: 'Utilities', title: '', amount: '', expense_date: new Date().toISOString().slice(0, 10), reference_no: '', description: '' });

  const load = (m = monthFilter) => {
    apiRequest<any[]>(`/api/expenses${m ? `?month=${m}` : ''}`).then(setRows).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/expenses', { method: 'POST', body: form });
      onToast('success', 'Expense recorded');
      setForm({ ...form, title: '', amount: '', reference_no: '', description: '' });
      load();
    } catch (err) { onToast('error', (err as Error).message); }
  };

  const total = rows.reduce((a, r) => a + Number(r.amount), 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={addExpense} className={`${cardCls} lg:col-span-4 space-y-3.5 h-fit`}>
        <h2 className="font-display text-base font-semibold flex items-center gap-2"><TrendingDown className="w-4 h-4 text-[#E8490F]" /> Record Society Expense</h2>
        <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          <option>Utilities</option><option>Landscaping</option><option>Security</option><option>Maintenance</option><option>Administration</option>
        </select>
        <input className={inputCls} required placeholder="Expense Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <input type="number" step="0.01" required className={inputCls} placeholder="Amount ($)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <input type="date" required className={inputCls} value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
        </div>
        <input className={inputCls} placeholder="Vendor Reference #" value={form.reference_no} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} />
        <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E8490F] text-white text-sm font-semibold">Record Expense</button>
      </form>

      <div className={`${cardCls} lg:col-span-8 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold">Expense Ledger</h2>
            <p className="text-xs text-neutral-500">Filtered Total: <span className="font-mono font-semibold text-[#E8490F]">${total.toFixed(2)}</span></p>
          </div>
          <div className="flex items-center gap-2">
            <input type="month" className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-xs" value={monthFilter} onChange={(e) => { setMonthFilter(e.target.value); load(e.target.value); }} />
            <button type="button" onClick={() => downloadCsv('society_expenses.csv', rows)} className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold">Export CSV</button>
            <button type="button" onClick={() => downloadAnalyticsPdf('Expense Report', { filter_month: monthFilter || 'All Time', total_expenses: `$${total.toFixed(2)}`, record_count: rows.length })} className="px-3 py-1.5 rounded-lg bg-[#E8490F] text-white text-xs font-semibold">Export PDF</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                <th className="py-2 font-medium">Date</th>
                <th className="py-2 font-medium">Category</th>
                <th className="py-2 font-medium">Title</th>
                <th className="py-2 font-medium">Ref</th>
                <th className="py-2 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                  <td className="py-2.5 font-mono text-xs">{r.expense_date}</td>
                  <td className="py-2.5 text-xs">{r.category}</td>
                  <td className="py-2.5 font-medium">{r.title}</td>
                  <td className="py-2.5 font-mono text-xs text-neutral-500">{r.reference_no || '—'}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold">${Number(r.amount).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// 6. ANALYTICS & REPORTS MODULE (Database-driven Chart.js + PDF & CSV exports)
export function AnalyticsModule({ theme }: { theme: 'dark' | 'light' }) {
  const [data, setData] = useState<any | null>(null);
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');

  const load = (y = year, m = month) => {
    const qs = new URLSearchParams();
    if (m) qs.set('month', m);
    else if (y) qs.set('year', y);
    apiRequest<any>(`/api/analytics?${qs.toString()}`).then(setData).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  if (!data) return <TableSkeleton rows={6} />;
  const s = data.summary;

  return (
    <div className="space-y-6">
      <div className={`${cardCls} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#E8490F]" />
          <div>
            <h2 className="font-display text-base font-semibold">Operational &amp; Financial Analytics</h2>
            <p className="text-xs text-neutral-500">Live aggregated metrics from active database records</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="px-3 py-1.5 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-xs" value={year} onChange={(e) => { setYear(e.target.value); setMonth(''); load(e.target.value, ''); }}>
            <option value="">All Years</option>
            <option value="2026">2026</option>
            <option value="2025">2025</option>
          </select>
          <input type="month" className="px-3 py-1.5 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-xs" value={month} onChange={(e) => { setMonth(e.target.value); load(year, e.target.value); }} />
          <button type="button" onClick={() => downloadCsv('societyhub_analytics.csv', [s])} className="px-3.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold">Export CSV</button>
          <button type="button" onClick={() => downloadAnalyticsPdf('Analytics Report', s)} className="px-3.5 py-1.5 rounded-lg bg-[#E8490F] text-white text-xs font-semibold">Export PDF</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Collected Revenue', val: s.total_collected || 0, prefix: '$', dec: 2 },
          { label: 'Outstanding Dues', val: s.outstanding_dues || 0, prefix: '$', dec: 2 },
          { label: 'Total Expenses', val: s.total_expenses || 0, prefix: '$', dec: 2 },
          { label: 'Net Operating Balance', val: s.net_balance || 0, prefix: '$', dec: 2 },
        ].map((k) => (
          <div key={k.label} className={cardCls}>
            <p className="text-xs text-neutral-500">{k.label}</p>
            <p className="text-2xl font-bold mt-2"><AnimatedCounter value={k.val} prefix={k.prefix} decimals={k.dec} /></p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={`${cardCls} lg:col-span-7`}>
          <h3 className="font-display text-sm font-semibold mb-4">Revenue vs Billed Trend</h3>
          <ChartCanvas
            type="bar"
            theme={theme}
            labels={(data.revenue_by_month || []).map((r: any) => r.month)}
            datasets={[
              { label: 'Billed ($)', data: (data.revenue_by_month || []).map((r: any) => Number(r.billed)), backgroundColor: 'rgba(232,73,15,0.45)' },
              { label: 'Collected ($)', data: (data.revenue_by_month || []).map((r: any) => Number(r.revenue)), backgroundColor: '#E8490F' },
            ]}
          />
        </div>
        <div className={`${cardCls} lg:col-span-5`}>
          <h3 className="font-display text-sm font-semibold mb-4">Expenses by Category</h3>
          <ChartCanvas
            type="doughnut"
            theme={theme}
            labels={(data.expenses_by_category || []).map((e: any) => e.category)}
            datasets={[{ label: 'Expenses', data: (data.expenses_by_category || []).map((e: any) => Number(e.total)), backgroundColor: ['#E8490F', '#FF6A2B', '#3B82F6', '#10B981', '#F59E0B'] }]}
          />
        </div>
      </div>
    </div>
  );
}
