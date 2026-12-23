-- Manutenção do carro: tabelas e regras de acesso.
-- Cole este arquivo inteiro em Supabase > SQL Editor > New query e clique em Run.
-- Pode rodar de novo sem problema: ele não apaga dados existentes.

create table if not exists public.cars (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome        text not null check (char_length(nome) between 1 and 60),
  placa       text check (char_length(placa) <= 10),
  km          integer not null default 0 check (km >= 0),
  km_at       timestamptz,
  created_at  timestamptz not null default now()
);

-- Data da última atualização do km (para bancos criados antes desta coluna existir).
alter table public.cars add column if not exists km_at timestamptz;

create table if not exists public.services (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  car_id      text not null references public.cars (id) on delete cascade,
  tipo        text not null check (char_length(tipo) between 1 and 60),
  data        date not null,
  km          integer not null default 0 check (km >= 0),
  custo       numeric(12,2) check (custo >= 0),
  local       text check (char_length(local) <= 60),
  obs         text check (char_length(obs) <= 300),
  int_km      integer not null default 0 check (int_km >= 0),
  int_m       integer not null default 0 check (int_m >= 0),
  created_at  timestamptz not null default now()
);

create index if not exists cars_user_idx on public.cars (user_id);
create index if not exists services_user_idx on public.services (user_id);
create index if not exists services_car_idx on public.services (car_id);

-- Cada pessoa só lê e altera as próprias linhas.
alter table public.cars enable row level security;
alter table public.services enable row level security;

drop policy if exists "cars: dono" on public.cars;
create policy "cars: dono" on public.cars
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "services: dono" on public.services;
create policy "services: dono" on public.services
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.cars c where c.id = car_id and c.user_id = (select auth.uid()))
  );

-- Visitantes sem login não têm acesso nenhum.
revoke all on public.cars, public.services from anon;
grant select, insert, update, delete on public.cars, public.services to authenticated;
