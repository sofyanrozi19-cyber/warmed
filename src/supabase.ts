import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://zgoqlmhdfghmoewvxzee.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_LHoxKHchbyjrKSiyvXnr7A_AMQKpITN';

export const SUPABASE_URL = (
  import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL
)
  .trim()
  .replace(/\/+$/, '');

export const SUPABASE_ANON_KEY = (
  import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY
).trim();

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const BOOTSTRAPPED_OWNER_EMAIL = 'palodemraya@gmail.com';

export function isSchemaMissingError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('SCHEMA_MISSING') ||
    msg.includes('PGRST205') ||
    msg.includes('42P01') ||
    msg.toLowerCase().includes('could not find the table') ||
    msg.toLowerCase().includes('does not exist')
  );
}

export function formatSupabaseError(error: unknown, context: string): never {
  const raw =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error);
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  if (
    code === 'PGRST205' ||
    code === '42P01' ||
    raw.toLowerCase().includes('could not find the table')
  ) {
    throw new Error(
      `SCHEMA_MISSING: Tabel database Supabase belum dibuat (${context}). Jalankan skrip SQL di Supabase SQL Editor.`
    );
  }

  if (raw.toLowerCase().includes('permission denied for table')) {
    throw new Error(
      `Izin tabel Supabase untuk akun login belum diaktifkan (${context}). Jalankan perintah GRANT di Supabase SQL Editor.`
    );
  }

  if (code === '42501' || raw.toLowerCase().includes('row-level security')) {
    throw new Error(
      `Akses ditolak oleh aturan keamanan database (${context}). Pastikan akun Google/email sudah terdaftar dengan benar atau periode tidak dikunci.`
    );
  }

  throw new Error(raw || `Gagal memproses data (${context}).`);
}
