import { LedgerTransaction, OwnerExpense } from '../types';

export function formatRupiah(value: number, showSign = false): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const formatted = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.abs(safe));
  if (safe < 0) return `-${formatted}`;
  if (showSign && safe > 0) return `+${formatted}`;
  return formatted;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDateId(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayIsoDate().slice(0, 7);
}

export function addMonthsIso(startDate: string, months: number): string {
  const [y, m, d] = startDate.split('-').map(Number);
  const dt = new Date(y, m - 1 + months, d);
  dt.setDate(dt.getDate() - 1);
  const ry = dt.getFullYear();
  const rm = String(dt.getMonth() + 1).padStart(2, '0');
  const rd = String(dt.getDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

export function listMonthKeysBetween(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  const [sy, sm] = startDate.split('-').map(Number);
  const [ey, em] = endDate.split('-').map(Number);
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 24) {
    result.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return result;
}

export function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, 1));
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

export async function compressReceiptImage(file: File): Promise<{
  dataUrl: string;
  sizeBytes: number;
}> {
  const maxDimension = 960;
  const targetMaxBytes = 195_000;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Gagal membaca file gambar nota.'));
      image.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membuka file nota.'));
    reader.readAsDataURL(file);
  });

  let width = img.width;
  let height = img.height;
  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung kompresi gambar.');

  let quality = 0.72;
  let scale = 1;
  let dataUrl = '';

  for (let attempt = 0; attempt < 6; attempt++) {
    const w = Math.max(320, Math.round(width * scale));
    const h = Math.max(240, Math.round(height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= targetMaxBytes) {
      return { dataUrl, sizeBytes: dataUrl.length };
    }
    quality = Math.max(0.38, quality - 0.1);
    scale *= 0.85;
  }

  if (dataUrl.length > 270_000) {
    throw new Error('Ukuran foto nota masih terlalu besar setelah kompresi. Gunakan foto yang lebih dekat/sederhana.');
  }
  return { dataUrl, sizeBytes: dataUrl.length };
}

export function txTypeLabel(type: LedgerTransaction['type']): string {
  switch (type) {
    case 'sisih':
      return 'Sisih Harian';
    case 'kulakan':
      return 'Kulakan';
    case 'operasional':
      return 'Operasional';
    case 'ppob':
      return 'PPOB & Transfer';
    case 'kasbon':
      return 'Kasbon';
    case 'mutasi':
      return 'Mutasi Cabang';
    default:
      return type;
  }
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const s = String(value ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportLedgerCsv(
  branchName: string,
  transactions: LedgerTransaction[],
  ownerExpenses: OwnerExpense[] = []
): void {
  const headers = [
    'Tanggal',
    'Jenis',
    'Keterangan',
    'Nominal (Rp)',
    'Omzet / Pokok PPOB (Rp)',
    'Sumber Dana',
    'Reimburse Talangan',
    'Status Verifikasi',
    'Dicatat Oleh',
  ];

  const rows = transactions.map((tx) => [
    tx.date,
    txTypeLabel(tx.type),
    tx.note || tx.category || '',
    tx.amount,
    tx.type === 'sisih' ? tx.omzetAmount ?? 0 : tx.type === 'ppob' ? tx.principalAmount ?? 0 : 0,
    tx.paymentSource === 'drawer'
      ? 'Kas Laci'
      : tx.paymentSource === 'ppob'
      ? 'Dompet PPOB'
      : 'Eksternal/Talangan',
    tx.isReimburseTalangan ? 'Ya (Dikecualikan)' : 'Tidak',
    tx.verifiedByOwner ? 'Terverifikasi' : 'Menunggu',
    tx.createdByEmail,
  ]);

  const expenseRows = ownerExpenses.map((ex) => [
    `${ex.monthKey}-01`,
    ex.category === 'sewa' ? 'Sewa Otomatis' : 'Gaji Otomatis',
    `${ex.label}${ex.kasbonDeduction > 0 ? ` (Potong Kasbon Rp ${ex.kasbonDeduction})` : ''}`,
    ex.grossAmount,
    ex.kasbonDeduction,
    'Kas Laci / Owner',
    'Tidak',
    'Otomatis',
    'Sistem AmanahWarung',
  ]);

  const csvContent = [headers, ...rows, ...expenseRows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `buku-kas-${sanitizeId(branchName).toLowerCase()}-${todayIsoDate()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
