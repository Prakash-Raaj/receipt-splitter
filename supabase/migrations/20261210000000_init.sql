-- TabTap schema: bills, items, claims + RLS + realtime + storage

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  title text,
  image_path text,
  subtotal numeric,
  tax numeric not null default 0,
  tip numeric not null default 0,
  status text not null default 'processing',
  error text,
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills on delete cascade,
  name text not null,
  price numeric not null default 0,
  qty int not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists items_bill_id_idx on public.items (bill_id);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items on delete cascade,
  bill_id uuid not null references public.bills on delete cascade,
  user_id uuid not null default auth.uid(),
  display_name text,
  created_at timestamptz not null default now(),
  unique (item_id, user_id)
);
create index if not exists claims_bill_id_idx on public.claims (bill_id);

-- ---------- RLS ----------
alter table public.bills  enable row level security;
alter table public.items  enable row level security;
alter table public.claims enable row level security;

-- bills
create policy "bills: read" on public.bills
  for select to authenticated using (true);
create policy "bills: owner insert" on public.bills
  for insert to authenticated with check (owner = auth.uid());
create policy "bills: owner update" on public.bills
  for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "bills: owner delete" on public.bills
  for delete to authenticated using (owner = auth.uid());

-- items (bill owner manages; everyone reads)
create policy "items: read" on public.items
  for select to authenticated using (true);
create policy "items: owner insert" on public.items
  for insert to authenticated
  with check (exists (select 1 from public.bills b where b.id = bill_id and b.owner = auth.uid()));
create policy "items: owner update" on public.items
  for update to authenticated
  using (exists (select 1 from public.bills b where b.id = bill_id and b.owner = auth.uid()))
  with check (exists (select 1 from public.bills b where b.id = bill_id and b.owner = auth.uid()));
create policy "items: owner delete" on public.items
  for delete to authenticated
  using (exists (select 1 from public.bills b where b.id = bill_id and b.owner = auth.uid()));

-- claims (users manage only their own)
create policy "claims: read" on public.claims
  for select to authenticated using (true);
create policy "claims: own insert" on public.claims
  for insert to authenticated with check (user_id = auth.uid());
create policy "claims: own delete" on public.claims
  for delete to authenticated using (user_id = auth.uid());

-- ---------- Realtime ----------
-- full replica identity so DELETE events carry bill_id etc.
alter table public.bills  replica identity full;
alter table public.items  replica identity full;
alter table public.claims replica identity full;
alter publication supabase_realtime add table public.bills, public.items, public.claims;

-- ---------- Storage ----------
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "receipts: upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'receipts');
create policy "receipts: read" on storage.objects
  for select to authenticated using (bucket_id = 'receipts');
create policy "receipts: owner delete" on storage.objects
  for delete to authenticated using (bucket_id = 'receipts' and owner_id = auth.uid()::text);
