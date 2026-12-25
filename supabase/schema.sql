-- =====================================================================
-- AmanahWarung — Skema Database PostgreSQL & Keamanan RLS (Supabase)
-- Jalankan seluruh skrip ini di Supabase Dashboard -> SQL Editor -> Run
-- =====================================================================

-- 1. Tabel Cabang (Branches)
create table if not exists public.branches (
  id text primary key,
  owner_id text not null,
  owner_email text not null,
  name text not null,
  location text not null default '',
  keeper_name text not null default '',
  keeper_email text not null default '',
  daily_sisih_target_pct numeric not null default 10 check (daily_sisih_target_pct >= 0 and daily_sisih_target_pct <= 100),
  opname_period_months int not null default 3 check (opname_period_months in (3, 6, 12)),
  active_period_id text not null,
  initial_drawer_cash numeric not null default 0 check (initial_drawer_cash >= 0),
  initial_ppob_balance numeric not null default 0 check (initial_ppob_balance >= 0),
  period_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_branches_owner_id on public.branches(owner_id);
create index if not exists idx_branches_owner_email on public.branches(lower(owner_email));
create index if not exists idx_branches_keeper_email on public.branches(lower(keeper_email));

-- 2. Pengaturan Rahasia Pemilik (HANYA PEMILIK)
create table if not exists public.owner_settings (
  branch_id text primary key references public.branches(id) on delete cascade,
  owner_id text not null,
  profit_share_owner_pct numeric not null default 50 check (profit_share_owner_pct >= 0 and profit_share_owner_pct <= 100),
  profit_share_keeper_pct numeric not null default 50 check (profit_share_keeper_pct >= 0 and profit_share_keeper_pct <= 100),
  monthly_rent numeric not null default 0 check (monthly_rent >= 0),
  rent_due_day int not null default 1 check (rent_due_day >= 1 and rent_due_day <= 28),
  sisih_account_name text not null default 'Rekening Tabungan Sisih',
  sisih_initial_balance numeric not null default 0 check (sisih_initial_balance >= 0),
  opening_inventory_total numeric not null default 0 check (opening_inventory_total >= 0),
  updated_at timestamptz not null default now()
);

-- 3. Daftar Karyawan (Terlihat oleh Pemilik & Penjaga cabangnya)
create table if not exists public.staff (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  name text not null,
  position text not null default 'Karyawan',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (branch_id, id)
);

-- 4. Gaji Karyawan (HANYA PEMILIK)
create table if not exists public.staff_salaries (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  staff_id text not null,
  staff_name text not null,
  monthly_salary numeric not null default 0 check (monthly_salary >= 0),
  updated_at timestamptz not null default now(),
  primary key (branch_id, id)
);

-- 5. Periode Stok Opname
create table if not exists public.periods (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  label text not null,
  start_date text not null,
  end_date text not null,
  duration_months int not null check (duration_months in (3, 6, 12)),
  status text not null default 'open' check (status in ('open', 'locked')),
  opening_inventory_value numeric not null default 0,
  opening_drawer_cash numeric not null default 0,
  opening_ppob_balance numeric not null default 0,
  opening_total_asset numeric not null default 0,
  closing_inventory_value numeric,
  closing_drawer_cash numeric,
  closing_ppob_balance numeric,
  closing_total_asset numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (branch_id, id)
);

-- 6. Stok Barang / Inventaris
create table if not exists public.inventory (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  name text not null,
  qty numeric not null default 0 check (qty >= 0),
  unit text not null default 'pcs',
  purchase_price numeric not null default 0 check (purchase_price >= 0),
  is_opening_stock boolean not null default false,
  updated_by_email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (branch_id, id)
);

-- 7. Foto Nota Terkompresi (Data URL)
create table if not exists public.receipts (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  image_data_url text not null,
  file_size_bytes int not null default 0,
  uploaded_by_uid text not null,
  uploaded_by_email text not null,
  created_at timestamptz not null default now(),
  primary key (branch_id, id)
);

-- 8. Buku Kas / Transaksi
create table if not exists public.transactions (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  period_id text not null,
  type text not null check (type in ('sisih', 'kulakan', 'operasional', 'ppob', 'kasbon', 'mutasi')),
  date text not null,
  amount numeric not null default 0 check (amount >= 0),
  omzet_amount numeric,
  principal_amount numeric,
  note text not null default '',
  category text,
  is_reimburse_talangan boolean not null default false,
  receipt_id text,
  kasbon_target_type text,
  kasbon_target_name text,
  kasbon_direction text,
  staff_id text,
  ppob_direction text,
  mutation_direction text,
  counterparty_branch_name text,
  payment_source text not null default 'drawer' check (payment_source in ('drawer', 'ppob', 'external')),
  verified_by_owner boolean not null default false,
  owner_note text,
  created_by_uid text not null,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (branch_id, id)
);

create index if not exists idx_transactions_branch_date on public.transactions(branch_id, date desc);

-- 9. Rekonsiliasi Saldo Dompet PPOB
create table if not exists public.reconciliations (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  period_id text not null,
  date text not null,
  system_balance numeric not null default 0,
  actual_balance numeric not null default 0 check (actual_balance >= 0),
  difference numeric not null default 0,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'verified')),
  created_by_uid text not null,
  created_by_email text not null,
  owner_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (branch_id, id)
);

create index if not exists idx_reconciliations_branch_date on public.reconciliations(branch_id, date desc);

-- 10. Riwayat Stok Opname
create table if not exists public.opnames (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  period_id text not null,
  date text not null,
  drawer_cash_actual numeric not null default 0 check (drawer_cash_actual >= 0),
  ppob_balance_actual numeric not null default 0 check (ppob_balance_actual >= 0),
  items_count int not null default 0,
  total_physical_value numeric not null default 0,
  system_value numeric not null default 0,
  difference_value numeric not null default 0,
  status text not null default 'submitted' check (status in ('submitted', 'verified')),
  note text not null default '',
  created_by_uid text not null,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (branch_id, id)
);

create index if not exists idx_opnames_branch_date on public.opnames(branch_id, date desc);

-- 11. Detail Item Per Stok Opname
create table if not exists public.opname_lines (
  branch_id text not null references public.branches(id) on delete cascade,
  opname_id text not null,
  id text not null,
  owner_id text not null,
  item_id text not null,
  item_name text not null,
  unit text not null default 'pcs',
  system_qty numeric not null default 0,
  physical_qty numeric not null default 0,
  purchase_price numeric not null default 0,
  diff_qty numeric not null default 0,
  physical_value numeric not null default 0,
  primary key (branch_id, opname_id, id),
  foreign key (branch_id, opname_id) references public.opnames(branch_id, id) on delete cascade
);

-- 12. Biaya Otomatis Sewa & Gaji (HANYA PEMILIK)
create table if not exists public.owner_expenses (
  branch_id text not null references public.branches(id) on delete cascade,
  id text not null,
  owner_id text not null,
  period_id text not null,
  month_key text not null,
  category text not null check (category in ('sewa', 'gaji')),
  staff_id text not null default '',
  label text not null,
  gross_amount numeric not null default 0 check (gross_amount >= 0),
  kasbon_deduction numeric not null default 0 check (kasbon_deduction >= 0),
  net_paid numeric not null default 0 check (net_paid >= 0),
  created_at timestamptz not null default now(),
  primary key (branch_id, id)
);

-- =====================================================================
-- Fungsi Bantu RLS (Non-Rekursif & Aman)
-- =====================================================================
create or replace function public.aw_current_email()
returns text
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

create or replace function public.is_branch_owner(p_branch_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.branches b
    where b.id = p_branch_id
      and (
        b.owner_id = auth.uid()::text
        or lower(b.owner_email) = public.aw_current_email()
      )
  );
$$;

create or replace function public.is_branch_keeper(p_branch_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.branches b
    where b.id = p_branch_id
      and b.keeper_email <> ''
      and lower(b.keeper_email) = public.aw_current_email()
  );
$$;

create or replace function public.is_branch_unlocked(p_branch_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.branches b
    where b.id = p_branch_id
      and b.period_locked = false
  );
$$;

-- =====================================================================
-- Aktifkan Row Level Security (RLS) pada Semua Tabel
-- =====================================================================
alter table public.branches enable row level security;
alter table public.owner_settings enable row level security;
alter table public.staff enable row level security;
alter table public.staff_salaries enable row level security;
alter table public.periods enable row level security;
alter table public.inventory enable row level security;
alter table public.receipts enable row level security;
alter table public.transactions enable row level security;
alter table public.reconciliations enable row level security;
alter table public.opnames enable row level security;
alter table public.opname_lines enable row level security;
alter table public.owner_expenses enable row level security;

-- Beri izin tabel & fungsi ke peran authenticated (tetap disaring ketat oleh RLS)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.branches,
  public.owner_settings,
  public.staff,
  public.staff_salaries,
  public.periods,
  public.inventory,
  public.receipts,
  public.transactions,
  public.reconciliations,
  public.opnames,
  public.opname_lines,
  public.owner_expenses
to authenticated;

grant execute on function public.aw_current_email() to authenticated;
grant execute on function public.is_branch_owner(text) to authenticated;
grant execute on function public.is_branch_keeper(text) to authenticated;
grant execute on function public.is_branch_unlocked(text) to authenticated;

-- Bersihkan kebijakan lama agar skrip aman dijalankan ulang
do $$
declare
  t text;
  p record;
begin
  for t in select unnest(array[
    'branches', 'owner_settings', 'staff', 'staff_salaries', 'periods',
    'inventory', 'receipts', 'transactions', 'reconciliations',
    'opnames', 'opname_lines', 'owner_expenses'
  ])
  loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t
    loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

-- branches: Pemilik akses penuh; Penjaga hanya baca cabangnya
create policy branches_owner_all on public.branches
  for all to authenticated
  using (owner_id = auth.uid()::text or lower(owner_email) = public.aw_current_email())
  with check (owner_id = auth.uid()::text or lower(owner_email) = public.aw_current_email());

create policy branches_keeper_select on public.branches
  for select to authenticated
  using (keeper_email <> '' and lower(keeper_email) = public.aw_current_email());

-- owner_settings (HANYA PEMILIK)
create policy owner_settings_owner_all on public.owner_settings
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

-- staff_salaries (HANYA PEMILIK)
create policy staff_salaries_owner_all on public.staff_salaries
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

-- owner_expenses (HANYA PEMILIK)
create policy owner_expenses_owner_all on public.owner_expenses
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

-- staff: Pemilik penuh; Penjaga hanya baca cabangnya
create policy staff_owner_all on public.staff
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

create policy staff_keeper_select on public.staff
  for select to authenticated
  using (public.is_branch_keeper(branch_id));

-- periods: Pemilik penuh; Penjaga hanya baca cabangnya
create policy periods_owner_all on public.periods
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

create policy periods_keeper_select on public.periods
  for select to authenticated
  using (public.is_branch_keeper(branch_id));

-- inventory: Pemilik penuh; Penjaga baca + tambah/ubah saat periode terbuka
create policy inventory_owner_all on public.inventory
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

create policy inventory_keeper_select on public.inventory
  for select to authenticated
  using (public.is_branch_keeper(branch_id));

create policy inventory_keeper_insert on public.inventory
  for insert to authenticated
  with check (public.is_branch_keeper(branch_id) and public.is_branch_unlocked(branch_id));

create policy inventory_keeper_update on public.inventory
  for update to authenticated
  using (public.is_branch_keeper(branch_id) and public.is_branch_unlocked(branch_id))
  with check (public.is_branch_keeper(branch_id) and public.is_branch_unlocked(branch_id));

-- receipts: Pemilik penuh; Penjaga baca + tambah saja (append-only) saat terbuka
create policy receipts_owner_all on public.receipts
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

create policy receipts_keeper_select on public.receipts
  for select to authenticated
  using (public.is_branch_keeper(branch_id));

create policy receipts_keeper_insert on public.receipts
  for insert to authenticated
  with check (
    public.is_branch_keeper(branch_id)
    and public.is_branch_unlocked(branch_id)
    and uploaded_by_uid = auth.uid()::text
  );

-- transactions: Pemilik penuh; Penjaga baca + tambah saja (append-only) saat terbuka
create policy transactions_owner_all on public.transactions
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

create policy transactions_keeper_select on public.transactions
  for select to authenticated
  using (public.is_branch_keeper(branch_id));

create policy transactions_keeper_insert on public.transactions
  for insert to authenticated
  with check (
    public.is_branch_keeper(branch_id)
    and public.is_branch_unlocked(branch_id)
    and created_by_uid = auth.uid()::text
    and verified_by_owner = false
  );

-- reconciliations: Pemilik penuh; Penjaga baca + tambah saja (append-only) saat terbuka
create policy reconciliations_owner_all on public.reconciliations
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

create policy reconciliations_keeper_select on public.reconciliations
  for select to authenticated
  using (public.is_branch_keeper(branch_id));

create policy reconciliations_keeper_insert on public.reconciliations
  for insert to authenticated
  with check (
    public.is_branch_keeper(branch_id)
    and public.is_branch_unlocked(branch_id)
    and created_by_uid = auth.uid()::text
    and status = 'pending'
  );

-- opnames: Pemilik penuh; Penjaga baca + tambah saja (append-only) saat terbuka
create policy opnames_owner_all on public.opnames
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

create policy opnames_keeper_select on public.opnames
  for select to authenticated
  using (public.is_branch_keeper(branch_id));

create policy opnames_keeper_insert on public.opnames
  for insert to authenticated
  with check (
    public.is_branch_keeper(branch_id)
    and public.is_branch_unlocked(branch_id)
    and created_by_uid = auth.uid()::text
    and status = 'submitted'
  );

-- opname_lines: Pemilik penuh; Penjaga baca + tambah saja saat terbuka
create policy opname_lines_owner_all on public.opname_lines
  for all to authenticated
  using (public.is_branch_owner(branch_id))
  with check (public.is_branch_owner(branch_id));

create policy opname_lines_keeper_select on public.opname_lines
  for select to authenticated
  using (public.is_branch_keeper(branch_id));

create policy opname_lines_keeper_insert on public.opname_lines
  for insert to authenticated
  with check (public.is_branch_keeper(branch_id) and public.is_branch_unlocked(branch_id));
