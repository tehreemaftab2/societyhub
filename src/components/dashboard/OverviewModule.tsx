import React, { useEffect, useState } from 'react';
import { Building2, Users, Home, ShieldCheck, MessageSquareWarning, Wallet, QrCode, Wrench, ArrowUpRight } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { SessionUser } from '../../lib/api.ts';
import { AnimatedCounter, StatusLabel, TableSkeleton } from '../ui/Primitives.tsx';
import { ChartCanvas } from '../ui/ChartCanvas.tsx';

export function OverviewModule({
  user,
  theme,
  onNavigate,
}: {
  user: SessionUser;
  theme: 'dark' | 'light';
  onNavigate: (tab: string) => void;
}) {
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<Record<string, any>>('/api/dashboard/overview')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user.role, user.society_id]);

  if (loading || !data) {
    return <TableSkeleton rows={6} />;
  }

  const cardClass = 'p-5 rounded-xl bg-white dark:bg-[#151515] border border-neutral-200 dark:border-neutral-800';

  if (user.role === 'super_admin') {
    const kpis = data.kpis;
    const months = (data.monthly_financials || []).map((m: any) => m.month);
    const billed = (data.monthly_financials || []).map((m: any) => Number(m.billed));
    const collected = (data.monthly_financials || []).map((m: any) => Number(m.collected));
    const socLabels = (data.society_distribution || []).map((s: any) => s.name);
    const socVals = (data.society_distribution || []).map((s: any) => Number(s.value));
    const roleLabels = (data.users_by_role || []).map((r: any) => r.label);
    const roleVals = (data.users_by_role || []).map((r: any) => Number(r.value));

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Societies', val: kpis.total_societies, icon: Building2, tab: 'societies' },
            { label: 'Total Users', val: kpis.total_users, icon: Users, tab: 'users' },
            { label: 'Total Properties', val: kpis.total_properties, icon: Home, tab: 'societies' },
            { label: 'Active Accounts', val: kpis.active_accounts, icon: ShieldCheck, tab: 'users' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <button
                key={k.label}
                type="button"
                onClick={() => onNavigate(k.tab)}
                className={`${cardClass} text-left hover:border-[#E8490F] transition-colors`}
              >
                <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400">
                  <span className="text-xs font-medium">{k.label}</span>
                  <Icon className="w-4 h-4 text-[#E8490F]" />
                </div>
                <p className="text-2xl font-bold mt-2 text-[#111111] dark:text-white">
                  <AnimatedCounter value={k.val} />
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${cardClass} lg:col-span-7`}>
            <h2 className="font-display text-sm font-semibold mb-4">Platform Billing vs Collections</h2>
            <ChartCanvas
              type="line"
              theme={theme}
              labels={months.length ? months : ['2026-11', '2026-12']}
              datasets={[
                { label: 'Billed ($)', data: billed.length ? billed : [0, 0], borderColor: '#E8490F', backgroundColor: 'rgba(232,73,15,0.14)', fill: true, tension: 0.35 },
                { label: 'Collected ($)', data: collected.length ? collected : [0, 0], borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.1)', fill: true, tension: 0.35 },
              ]}
            />
          </div>
          <div className={`${cardClass} lg:col-span-5`}>
            <h2 className="font-display text-sm font-semibold mb-4">Users by Role Distribution</h2>
            <ChartCanvas
              type="doughnut"
              theme={theme}
              labels={roleLabels}
              datasets={[{ label: 'Users', data: roleVals, backgroundColor: ['#E8490F', '#FF6A2B', '#3B82F6', '#10B981', '#A855F7'] }]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${cardClass} lg:col-span-5`}>
            <h2 className="font-display text-sm font-semibold mb-4">Properties per Society</h2>
            <ChartCanvas
              type="bar"
              theme={theme}
              labels={socLabels}
              datasets={[{ label: 'Units', data: socVals, backgroundColor: '#E8490F' }]}
              height={210}
            />
          </div>

          <div className={`${cardClass} lg:col-span-7 overflow-x-auto`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-sm font-semibold">Recently Registered Societies</h2>
              <button type="button" onClick={() => onNavigate('societies')} className="text-xs font-semibold text-[#E8490F] inline-flex items-center gap-1">
                Manage <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                  <th className="py-2 font-medium">Society</th>
                  <th className="py-2 font-medium">City</th>
                  <th className="py-2 font-medium text-right">Units</th>
                  <th className="py-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {(data.recent_societies || []).map((s: any) => (
                  <tr key={s.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                    <td className="py-2.5 font-medium">{s.name}</td>
                    <td className="py-2.5 text-neutral-500">{s.city}, {s.state}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{s.property_count}</td>
                    <td className="py-2.5 text-right"><StatusLabel status={s.is_active ? 'Active' : 'Inactive'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'society_admin') {
    const k = data.kpis;
    const months = (data.monthly_trend || []).map((m: any) => m.month);
    const billed = (data.monthly_trend || []).map((m: any) => Number(m.billed));
    const collected = (data.monthly_trend || []).map((m: any) => Number(m.collected));
    const compLabels = (data.complaint_distribution || []).map((c: any) => c.label);
    const compVals = (data.complaint_distribution || []).map((c: any) => Number(c.value));
    const visDays = (data.visitor_activity || []).map((v: any) => v.day).reverse();
    const visCounts = (data.visitor_activity || []).map((v: any) => Number(v.count)).reverse();

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[
            { label: 'Total Residents', val: k.total_residents, icon: Users, tab: 'residents' },
            { label: 'Total Properties', val: k.total_properties, icon: Home, tab: 'properties' },
            { label: "Today's Visitors", val: k.todays_visitors, icon: QrCode, tab: 'visitors' },
            { label: 'Pending Complaints', val: k.pending_complaints, icon: MessageSquareWarning, tab: 'complaints' },
            { label: 'Outstanding Dues', val: k.outstanding_dues, prefix: '$', decimals: 2, icon: Wallet, tab: 'pos' },
            { label: 'Monthly Collections', val: k.monthly_collections, prefix: '$', decimals: 2, icon: Wrench, tab: 'payments' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className={`${cardClass} text-left hover:border-[#E8490F] transition-colors`}
              >
                <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400">
                  <span className="text-xs font-medium truncate">{item.label}</span>
                  <Icon className="w-4 h-4 text-[#E8490F] shrink-0" />
                </div>
                <p className="text-xl font-bold mt-2 text-[#111111] dark:text-white">
                  <AnimatedCounter value={item.val} prefix={item.prefix} decimals={item.decimals || 0} />
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${cardClass} lg:col-span-7`}>
            <h2 className="font-display text-sm font-semibold mb-4">Monthly Billing &amp; Collection Trend</h2>
            <ChartCanvas
              type="line"
              theme={theme}
              labels={months.length ? months : ['2026-11', '2026-12']}
              datasets={[
                { label: 'Billed ($)', data: billed.length ? billed : [0, 0], borderColor: '#E8490F', backgroundColor: 'rgba(232,73,15,0.12)', fill: true, tension: 0.35 },
                { label: 'Collected ($)', data: collected.length ? collected : [0, 0], borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.12)', fill: true, tension: 0.35 },
              ]}
            />
          </div>
          <div className={`${cardClass} lg:col-span-5`}>
            <h2 className="font-display text-sm font-semibold mb-4">Complaint Status Distribution</h2>
            <ChartCanvas
              type="doughnut"
              theme={theme}
              labels={compLabels.length ? compLabels : ['None']}
              datasets={[{ label: 'Tickets', data: compVals.length ? compVals : [1], backgroundColor: ['#E8490F', '#F59E0B', '#10B981'] }]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${cardClass} lg:col-span-5`}>
            <h2 className="font-display text-sm font-semibold mb-4">Recent Gate Visitor Activity</h2>
            <ChartCanvas
              type="bar"
              theme={theme}
              labels={visDays.length ? visDays : ['Today']}
              datasets={[{ label: 'Entries', data: visCounts.length ? visCounts : [0], backgroundColor: '#FF6A2B' }]}
              height={210}
            />
          </div>

          <div className={`${cardClass} lg:col-span-7 overflow-x-auto`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-sm font-semibold">Recent Payments &amp; Pending Approvals</h2>
              <button type="button" onClick={() => onNavigate('pos')} className="px-3 py-1.5 rounded-lg bg-[#E8490F] text-white text-xs font-semibold">
                Open POS Counter
              </button>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 text-left">
                  <th className="py-2 font-medium">Resident</th>
                  <th className="py-2 font-medium">Invoice</th>
                  <th className="py-2 font-medium">Method</th>
                  <th className="py-2 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(data.recent_payments || []).map((py: any) => (
                  <tr key={py.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                    <td className="py-2.5 font-medium">{py.resident_name}</td>
                    <td className="py-2.5 font-mono text-xs">{py.invoice_number}</td>
                    <td className="py-2.5 text-neutral-500">{py.payment_method}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-500">
                      ${Number(py.amount).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'resident') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Outstanding Dues', val: k.outstanding_dues, prefix: '$', decimals: 2, tab: 'my-invoices' },
            { label: 'Expected Visitors', val: k.expected_visitors, tab: 'my-visitors' },
            { label: 'Open Complaints', val: k.open_complaints, tab: 'complaints' },
            { label: 'Active Maintenance', val: k.active_maintenance, tab: 'maintenance' },
          ].map((c) => (
            <button key={c.label} type="button" onClick={() => onNavigate(c.tab)} className={`${cardClass} text-left hover:border-[#E8490F] transition-colors`}>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{c.label}</p>
              <p className="text-2xl font-bold mt-2 text-[#111111] dark:text-white">
                <AnimatedCounter value={c.val} prefix={c.prefix} decimals={c.decimals || 0} />
              </p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${cardClass} lg:col-span-5 space-y-3`}>
            <h2 className="font-display text-sm font-semibold">My Assigned Property</h2>
            {data.property ? (
              <div className="space-y-2 text-sm">
                <p className="text-2xl font-bold text-[#E8490F]">{data.property.property_number}</p>
                <p className="text-neutral-500">{data.property.block_name} · {data.property.street_name}</p>
                <p className="text-xs text-neutral-500">{data.property.property_type} · {data.property.area_sqft} sq.ft · {data.property.ownership_type}</p>
              </div>
            ) : (
              <p className="text-xs text-neutral-500">No unit assigned yet. Contact your Society Admin.</p>
            )}
          </div>
          <div className={`${cardClass} lg:col-span-7`}>
            <h2 className="font-display text-sm font-semibold mb-3">Published Community Notices</h2>
            <div className="space-y-3">
              {(data.notices || []).map((n: any) => (
                <div key={n.id} className="pb-3 border-b border-neutral-100 dark:border-neutral-800/70 last:border-0">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{n.title}</p>
                    <StatusLabel status={n.priority} />
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">{n.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'security_guard') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Expected Visitors', val: k.expected_today, tab: 'expected-visitors' },
            { label: 'Currently Inside', val: k.inside_now, tab: 'visitor-exit' },
            { label: 'Exited Today', val: k.exited_today, tab: 'visitor-history' },
            { label: 'Open Incidents', val: k.open_incidents, tab: 'incidents' },
          ].map((c) => (
            <button key={c.label} type="button" onClick={() => onNavigate(c.tab)} className={`${cardClass} text-left hover:border-[#E8490F] transition-colors`}>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{c.label}</p>
              <p className="text-2xl font-bold mt-2"><AnimatedCounter value={c.val} /></p>
            </button>
          ))}
        </div>
        <div className={cardClass}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm font-semibold">Visitors Currently Inside Premises</h2>
            <button type="button" onClick={() => onNavigate('visitor-entry')} className="px-3 py-1.5 rounded-lg bg-[#E8490F] text-white text-xs font-semibold">
              Verify &amp; Check-In Visitor
            </button>
          </div>
          {(data.inside_list || []).length === 0 ? (
            <p className="text-xs text-neutral-500">All visitors have exited.</p>
          ) : (
            <div className="space-y-2">
              {(data.inside_list || []).map((v: any) => (
                <div key={v.id} className="flex items-center justify-between py-2 border-b border-neutral-100 dark:border-neutral-800 text-sm">
                  <div>
                    <span className="font-semibold">{v.visitor_name}</span>
                    <span className="text-xs text-neutral-500 ml-2">Unit {v.property_number} · {v.purpose}</span>
                  </div>
                  <StatusLabel status={v.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Staff overview
  const k = data.kpis;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active Assignments', val: k.active_assignments, tab: 'my-tasks' },
          { label: 'Completed Tasks', val: k.completed_tasks, tab: 'task-history' },
          { label: 'Assigned Complaints', val: k.assigned_complaints, tab: 'my-tasks' },
          { label: 'Checked In Today', val: k.checked_in_today, tab: 'attendance' },
        ].map((c) => (
          <button key={c.label} type="button" onClick={() => onNavigate(c.tab)} className={`${cardClass} text-left hover:border-[#E8490F] transition-colors`}>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{c.label}</p>
            <p className="text-2xl font-bold mt-2"><AnimatedCounter value={c.val} /></p>
          </button>
        ))}
      </div>
      <div className={cardClass}>
        <h2 className="font-display text-sm font-semibold mb-3">Recent Work Orders</h2>
        <div className="space-y-2">
          {(data.my_tasks || []).map((t: any) => (
            <div key={t.id} className="flex items-center justify-between py-2.5 border-b border-neutral-100 dark:border-neutral-800 text-sm">
              <div>
                <p className="font-semibold">{t.request_number} · {t.title}</p>
                <p className="text-xs text-neutral-500">Unit {t.property_number} · Scheduled {t.scheduled_date}</p>
              </div>
              <StatusLabel status={t.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
