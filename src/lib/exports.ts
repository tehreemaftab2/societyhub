import { jsPDF } from 'jspdf';

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>): void {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escapeCell(r[h])).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface InvoiceRecord {
  invoice_number: string;
  billing_month: string;
  issue_date: string;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  late_fee: number;
  status: string;
  resident_name: string;
  resident_code: string;
  property_number: string;
  society_name: string;
  society_address?: string;
  society_email?: string;
  items?: Array<{ description: string; quantity: number; unit_price: number; line_total: number }>;
}

export function downloadInvoicePdf(inv: InvoiceRecord): void {
  const doc = new jsPDF();
  doc.setFillColor(17, 17, 17);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setTextColor(232, 73, 15);
  doc.setFontSize(18);
  doc.text('SOCIETYHUB', 14, 17);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.text(inv.society_name || 'Residential Society', 14, 25);
  doc.setFontSize(14);
  doc.text('MAINTENANCE INVOICE', 196, 17, { align: 'right' });
  doc.setFontSize(10);
  doc.text(inv.invoice_number, 196, 25, { align: 'right' });

  doc.setTextColor(30, 30, 30);
  doc.setFontSize(10);
  doc.text(`Resident: ${inv.resident_name} (${inv.resident_code})`, 14, 48);
  doc.text(`Property Unit: ${inv.property_number}`, 14, 54);
  doc.text(`Billing Month: ${inv.billing_month}`, 14, 60);
  doc.text(`Issue Date: ${inv.issue_date}`, 140, 48);
  doc.text(`Due Date: ${inv.due_date}`, 140, 54);
  doc.text(`Status: ${inv.status}`, 140, 60);

  doc.setDrawColor(220, 220, 220);
  doc.line(14, 68, 196, 68);
  doc.setFontSize(10);
  doc.text('Description', 14, 75);
  doc.text('Qty', 120, 75);
  doc.text('Unit Price', 145, 75);
  doc.text('Total', 196, 75, { align: 'right' });
  doc.line(14, 78, 196, 78);

  let y = 86;
  const items = inv.items && inv.items.length > 0 ? inv.items : [{ description: 'Monthly Society Maintenance', quantity: 1, unit_price: inv.total_amount, line_total: inv.total_amount }];
  items.forEach((it) => {
    doc.text(String(it.description), 14, y);
    doc.text(String(it.quantity), 120, y);
    doc.text(`$${Number(it.unit_price).toFixed(2)}`, 145, y);
    doc.text(`$${Number(it.line_total).toFixed(2)}`, 196, y, { align: 'right' });
    y += 8;
  });

  doc.line(14, y + 2, 196, y + 2);
  y += 12;
  doc.text(`Late Fee: $${Number(inv.late_fee || 0).toFixed(2)}`, 196, y, { align: 'right' });
  y += 7;
  doc.text(`Paid Amount: $${Number(inv.paid_amount || 0).toFixed(2)}`, 196, y, { align: 'right' });
  y += 8;
  doc.setFontSize(12);
  doc.setTextColor(232, 73, 15);
  const balance = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
  doc.text(`Total Invoice: $${Number(inv.total_amount).toFixed(2)}  |  Balance Due: $${balance.toFixed(2)}`, 196, y, { align: 'right' });

  doc.save(`${inv.invoice_number}.pdf`);
}

export interface ReceiptRecord {
  receipt_number: string;
  payment_reference: string;
  issued_at: string;
  amount: number;
  payment_method: string;
  invoice_number: string;
  billing_month: string;
  resident_name: string;
  resident_code: string;
  property_number: string;
  society_name: string;
  society_address?: string;
}

export function downloadReceiptPdf(rcp: ReceiptRecord): void {
  const doc = new jsPDF();
  doc.setFillColor(17, 17, 17);
  doc.rect(0, 0, 210, 38, 'F');
  doc.setTextColor(232, 73, 15);
  doc.setFontSize(18);
  doc.text('SOCIETYHUB OFFICIAL RECEIPT', 14, 17);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text(rcp.society_name || 'Residential Society', 14, 25);
  doc.text(rcp.society_address || '', 14, 31);

  doc.setTextColor(25, 25, 25);
  doc.setFontSize(11);
  doc.text(`Receipt Number: ${rcp.receipt_number}`, 14, 52);
  doc.text(`Payment Reference: ${rcp.payment_reference}`, 14, 60);
  doc.text(`Issued Timestamp: ${rcp.issued_at}`, 14, 68);

  doc.line(14, 75, 196, 75);
  doc.text(`Received From: ${rcp.resident_name} (${rcp.resident_code})`, 14, 85);
  doc.text(`Property Unit: ${rcp.property_number}`, 14, 93);
  doc.text(`Applied to Invoice: ${rcp.invoice_number} (${rcp.billing_month})`, 14, 101);
  doc.text(`Payment Method: ${rcp.payment_method}`, 14, 109);

  doc.setFillColor(247, 247, 247);
  doc.rect(14, 120, 182, 24, 'F');
  doc.setTextColor(17, 17, 17);
  doc.setFontSize(14);
  doc.text(`Amount Paid: $${Number(rcp.amount).toFixed(2)}`, 22, 135);
  doc.setFontSize(10);
  doc.setTextColor(22, 163, 74);
  doc.text('STATUS: PAID & VERIFIED', 188, 135, { align: 'right' });

  doc.setTextColor(110, 110, 110);
  doc.setFontSize(9);
  doc.text('This receipt was automatically generated by SocietyHub Financial Ledger.', 14, 160);
  doc.save(`${rcp.receipt_number}.pdf`);
}

export function downloadAnalyticsPdf(title: string, summary: Record<string, unknown>): void {
  const doc = new jsPDF();
  doc.setFillColor(17, 17, 17);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(232, 73, 15);
  doc.setFontSize(16);
  doc.text(`SOCIETYHUB — ${title.toUpperCase()}`, 14, 19);

  doc.setTextColor(30, 30, 30);
  doc.setFontSize(10);
  doc.text(`Generated At: ${new Date().toLocaleString()}`, 14, 40);
  let y = 52;
  Object.entries(summary).forEach(([k, v]) => {
    const label = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    doc.text(label, 14, y);
    doc.text(String(v ?? 0), 180, y, { align: 'right' });
    doc.setDrawColor(235, 235, 235);
    doc.line(14, y + 2, 196, y + 2);
    y += 9;
    if (y > 275) {
      doc.addPage();
      y = 20;
    }
  });
  doc.save(`${title.toLowerCase().replace(/\s+/g, '_')}.pdf`);
}
