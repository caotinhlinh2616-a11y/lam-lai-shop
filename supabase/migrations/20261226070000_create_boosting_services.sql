create table if not exists public.boosting_services (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  price bigint,
  image_url text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint boosting_services_price_check check (price is null or price >= 0)
);
alter table public.boosting_services enable row level security;
revoke all on table public.boosting_services from anon, authenticated;
grant all on table public.boosting_services to service_role;
