import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, AlertCircle, Info, Building2 } from 'lucide-react';

export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#E8490F] text-white shadow-sm">
        <Building2 className="w-4 h-4" />
      </span>
      <span className={`font-display text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-[#111111] dark:text-white'}`}>
        Society<span className="text-[#E8490F]">Hub</span>
      </span>
    </span>
  );
}

export function AnimatedCounter({ value, prefix = '', suffix = '', decimals = 0 }: { value: number; prefix?: string; suffix?: string; decimals?: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame = 0;
    const totalFrames = 18;
    const start = 0;
    const target = Number(value) || 0;
    const timer = window.setInterval(() => {
      frame += 1;
      const progress = Math.min(1, frame / totalFrames);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + (target - start) * eased);
      if (frame >= totalFrames) window.clearInterval(timer);
    }, 18);
    return () => window.clearInterval(timer);
  }, [value]);

  const formatted = decimals > 0
    ? display.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : Math.round(display).toLocaleString();

  return <span className="tabular-nums font-mono">{prefix}{formatted}{suffix}</span>;
}

export function StatusLabel({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  let tone = 'text-neutral-600 dark:text-neutral-300';
  if (['paid', 'approved', 'active', 'resolved', 'completed', 'settled', 'present', 'checked in', 'available'].some((k) => s.includes(k))) {
    tone = 'text-emerald-600 dark:text-emerald-400';
  } else if (['pending', 'partially', 'in progress', 'assigned', 'expected', 'scheduled', 'inside', 'medium'].some((k) => s.includes(k))) {
    tone = 'text-amber-600 dark:text-amber-400';
  } else if (['unpaid', 'rejected', 'inactive', 'open', 'high', 'critical', 'cancelled', 'exited'].some((k) => s.includes(k))) {
    tone = s.includes('exited') ? 'text-neutral-500 dark:text-neutral-400' : 'text-rose-600 dark:text-rose-400';
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-tight whitespace-nowrap ${tone}`}>
      {status}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-fade-slide" role="dialog" aria-modal="true">
      <div className={`w-full ${maxWidth} rounded-xl bg-white dark:bg-[#191919] border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <h3 className="font-display text-base font-semibold text-[#111111] dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function ToastStack({ toasts, onDismiss }: { toasts: ToastMessage[]; onDismiss: (id: number) => void }) {
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#1E1E1E] border border-neutral-200 dark:border-neutral-700 shadow-xl animate-fade-slide"
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />}
          {t.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />}
          {t.type === 'info' && <Info className="w-4 h-4 text-[#E8490F] mt-0.5 shrink-0" />}
          <p className="text-sm text-[#111111] dark:text-neutral-100 flex-1">{t.text}</p>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="py-12 px-6 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-xl">
      <p className="font-display text-sm font-semibold text-[#111111] dark:text-white">{title}</p>
      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/70 animate-pulse" />
      ))}
    </div>
  );
}
