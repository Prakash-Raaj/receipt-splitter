-- TabTap bill chat
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills on delete cascade,
  user_id uuid not null default auth.uid(),
  display_name text,
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists messages_bill_id_created_idx on public.messages (bill_id, created_at);

alter table public.messages enable row level security;

create policy "messages: read" on public.messages
  for select to authenticated using (true);
create policy "messages: own insert" on public.messages
  for insert to authenticated with check (user_id = auth.uid());
create policy "messages: own delete" on public.messages
  for delete to authenticated using (user_id = auth.uid());

alter table public.messages replica identity full;
alter publication supabase_realtime add table public.messages;
