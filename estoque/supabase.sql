-- Banco do estoque Buy Club, no mesmo projeto Supabase do mapa mental.
-- Rode uma vez no SQL Editor do Supabase. Não mexe na tabela `mapas`.
create table if not exists public.estoque (
  id text primary key,
  dados jsonb not null default '{}'::jsonb,
  rev text,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);

alter table public.estoque enable row level security;

-- só quem entra com usuário (IK ou CW) lê e grava
drop policy if exists "estoque_ler" on public.estoque;
create policy "estoque_ler" on public.estoque for select to authenticated using (true);
drop policy if exists "estoque_criar" on public.estoque;
create policy "estoque_criar" on public.estoque for insert to authenticated with check (true);
drop policy if exists "estoque_editar" on public.estoque;
create policy "estoque_editar" on public.estoque for update to authenticated using (true) with check (true);

-- atualização ao vivo entre aparelhos
do $$ begin
  alter publication supabase_realtime add table public.estoque;
exception when duplicate_object then null; end $$;
