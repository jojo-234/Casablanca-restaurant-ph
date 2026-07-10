-- =========================================================
-- CASABLANCA RESTAURANT SPORTS BAR & KARAOKE — FULL SCHEMA
-- Project: coggfmkixbsbrxnzbuka
-- Run this entire file once in Supabase SQL Editor
-- =========================================================

create extension if not exists pgcrypto;

-- ---------- ENUMS ----------
do $$ begin
  create type user_role as enum ('customer','admin','manager','cashier','kitchen','rider');
exception when duplicate_object then null; end $$;

do $$ begin
  create type order_status as enum ('pending','confirmed','preparing','out_for_delivery','ready','delivered','cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type order_type as enum ('delivery','pickup','dining');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_method as enum ('paystack','flutterwave','card','transfer','cash');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_status as enum ('pending','paid','failed','refunded');
exception when duplicate_object then null; end $$;

do $$ begin
  create type reservation_status as enum ('pending','confirmed','cancelled','completed');
exception when duplicate_object then null; end $$;

-- ---------- PROFILES ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  email text,
  role user_role not null default 'customer',
  loyalty_points int not null default 0,
  loyalty_tier text not null default 'bronze',
  wallet_balance numeric(12,2) not null default 0,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- ---------- FEATURE FLAGS ----------
create table if not exists public.feature_flags (
  key text primary key,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.feature_flags (key, enabled) values
  ('online_ordering', true), ('reservations', true), ('loyalty_program', true),
  ('reviews', true), ('happy_hour_banner', true), ('maintenance_mode', false)
on conflict (key) do nothing;

-- ---------- SITE SETTINGS (CMS) ----------
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.site_settings (key, value) values
  ('hero', '{"headline":"The Only 24/7 Restaurant in Port Harcourt","subheadline":"Nigerian meals, grills and seafood by day. Live football and cocktails by night."}'),
  ('contact', '{"address":"2 Sani Abacha Road, Casablanca Junction, Port Harcourt, Rivers State","phone1":"+2348066627541","phone2":"+2349084760632","hours":"Open 24 Hours, 7 Days a Week"}'),
  ('announcement', '{"text":"","active": false}')
on conflict (key) do nothing;

-- ---------- MENU ----------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  sort_order int not null default 0
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  description text,
  price numeric(12,2) not null,
  calories int,
  prep_time_minutes int,
  image_url text,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- COUPONS ----------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  discount_type text not null check (discount_type in ('percent','fixed')),
  discount_value numeric(12,2) not null,
  min_order numeric(12,2) default 0,
  usage_limit int,
  times_used int not null default 0,
  expires_at timestamptz,
  active boolean not null default true
);

-- ---------- ORDERS ----------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles(id) on delete set null,
  guest_name text,
  guest_phone text,
  order_type order_type not null default 'delivery',
  status order_status not null default 'pending',
  payment_method payment_method not null default 'cash',
  payment_status payment_status not null default 'pending',
  payment_reference text,
  subtotal numeric(12,2) not null default 0,
  delivery_fee numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  coupon_code text,
  delivery_address text,
  proof_of_payment_url text,
  notes text,
  estimated_delivery_minutes int default 45,
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name text not null,
  price numeric(12,2) not null,
  quantity int not null default 1,
  subtotal numeric(12,2) not null
);

-- ---------- RESERVATIONS ----------
create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles(id) on delete set null,
  name text not null,
  phone text not null,
  email text,
  reservation_date date not null,
  reservation_time time not null,
  guests int not null check (guests > 0 and guests <= 100),
  occasion text default 'none',
  area text default 'restaurant',
  special_requests text,
  status reservation_status not null default 'pending',
  created_at timestamptz not null default now()
);

-- ---------- LOYALTY / WALLET ----------
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12,2) not null,
  type text not null check (type in ('credit','debit')),
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.loyalty_events (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  points int not null,
  reason text,
  created_at timestamptz not null default now()
);

-- ---------- GALLERY / EVENTS ----------
create table if not exists public.gallery (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'restaurant',
  image_url text not null,
  caption text,
  sort_order int not null default 0
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  event_date timestamptz,
  image_url text,
  recurring_day text,
  active boolean not null default true
);

-- ---------- REVIEWS ----------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  name text not null,
  rating int not null check (rating between 1 and 5),
  comment text,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- QR CODES ----------
create table if not exists public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  slug text unique not null,
  target_url text,
  image_url text,
  active boolean not null default true
);
insert into public.qr_codes (label, slug, target_url) values
  ('Website','website',null), ('Menu','menu',null), ('Order','order',null),
  ('Reservation','reservation',null), ('WiFi','wifi',null), ('App Download','app',null)
on conflict (slug) do nothing;

-- ---------- NOTIFICATIONS ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles(id) on delete cascade,
  title text not null,
  message text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- ADDRESSES ----------
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  label text default 'Home',
  address text not null,
  is_default boolean not null default false
);

-- ---------- AUDIT LOG ----------
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

-- =========================================================
-- ROW LEVEL SECURITY
-- =========================================================
alter table public.profiles enable row level security;
alter table public.feature_flags enable row level security;
alter table public.site_settings enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reservations enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.loyalty_events enable row level security;
alter table public.gallery enable row level security;
alter table public.events enable row level security;
alter table public.reviews enable row level security;
alter table public.qr_codes enable row level security;
alter table public.notifications enable row level security;
alter table public.addresses enable row level security;
alter table public.audit_log enable row level security;

create or replace function public.is_staff()
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin','manager','cashier','kitchen','rider')
  );
$$;

create policy "read own profile" on public.profiles for select using (auth.uid() = id or public.is_staff());
create policy "update own profile" on public.profiles for update using (auth.uid() = id);
create policy "insert own profile" on public.profiles for insert with check (auth.uid() = id);

create policy "public read categories" on public.categories for select using (true);
create policy "staff write categories" on public.categories for all using (public.is_staff()) with check (public.is_staff());

create policy "public read menu" on public.menu_items for select using (true);
create policy "staff write menu" on public.menu_items for all using (public.is_staff()) with check (public.is_staff());

create policy "public read gallery" on public.gallery for select using (true);
create policy "staff write gallery" on public.gallery for all using (public.is_staff()) with check (public.is_staff());

create policy "public read events" on public.events for select using (true);
create policy "staff write events" on public.events for all using (public.is_staff()) with check (public.is_staff());

create policy "public read qr" on public.qr_codes for select using (active);
create policy "staff write qr" on public.qr_codes for all using (public.is_staff()) with check (public.is_staff());

create policy "public read settings" on public.site_settings for select using (true);
create policy "staff write settings" on public.site_settings for all using (public.is_staff()) with check (public.is_staff());

create policy "public read flags" on public.feature_flags for select using (true);
create policy "staff write flags" on public.feature_flags for all using (public.is_staff()) with check (public.is_staff());

create policy "public read active coupons" on public.coupons for select using (active);
create policy "staff write coupons" on public.coupons for all using (public.is_staff()) with check (public.is_staff());

create policy "anyone can create order" on public.orders for insert with check (true);
create policy "customer reads own orders" on public.orders for select using (customer_id = auth.uid() or public.is_staff());
create policy "staff updates orders" on public.orders for update using (public.is_staff());

create policy "anyone can create order items" on public.order_items for insert with check (true);
create policy "read own order items" on public.order_items for select using (
  public.is_staff() or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())
);

create policy "anyone can create reservation" on public.reservations for insert with check (true);
create policy "read own reservations" on public.reservations for select using (customer_id = auth.uid() or public.is_staff());
create policy "staff updates reservations" on public.reservations for update using (public.is_staff());

create policy "read own wallet" on public.wallet_transactions for select using (customer_id = auth.uid() or public.is_staff());
create policy "staff writes wallet" on public.wallet_transactions for insert with check (public.is_staff());
create policy "read own loyalty" on public.loyalty_events for select using (customer_id = auth.uid() or public.is_staff());
create policy "staff writes loyalty" on public.loyalty_events for insert with check (public.is_staff());

create policy "public read approved reviews" on public.reviews for select using (approved = true or public.is_staff());
create policy "customer creates review" on public.reviews for insert with check (true);
create policy "staff manages reviews" on public.reviews for update using (public.is_staff());

create policy "read own notifications" on public.notifications for select using (customer_id = auth.uid() or public.is_staff());
create policy "staff sends notifications" on public.notifications for insert with check (public.is_staff());
create policy "customer marks read" on public.notifications for update using (customer_id = auth.uid());

create policy "manage own addresses" on public.addresses for all using (customer_id = auth.uid()) with check (customer_id = auth.uid());

create policy "staff read audit" on public.audit_log for select using (public.is_staff());
create policy "staff write audit" on public.audit_log for insert with check (public.is_staff());

-- =========================================================
-- SEED DATA
-- =========================================================
insert into public.categories (name, slug, sort_order) values
  ('Nigerian Meals','nigerian',1), ('Pizza','pizza',2), ('Barbecue','bbq',3),
  ('Shawarma','shawarma',4), ('Chinese','chinese',5), ('Seafood','seafood',6),
  ('Grills','grills',7), ('Breakfast','breakfast',8), ('Desserts','desserts',9),
  ('Cocktails','cocktails',10), ('Mocktails','mocktails',11), ('Beer','beer',12),
  ('Wine','wine',13), ('Whiskey','whiskey',14), ('Champagne','champagne',15), ('Shisha','shisha',16)
on conflict (slug) do nothing;

insert into public.menu_items (category_id, name, description, price, calories, prep_time_minutes, image_url, is_featured)
select c.id, v.name, v.description, v.price, v.calories, v.prep_time, v.image_url, v.featured
from (values
  ('nigerian','Jollof Rice & Grilled Chicken','Smoky party jollof, grilled chicken thigh, fried plantain.',6500,780,20,'https://images.unsplash.com/photo-1604329760661-e71dc83f8f26?q=80&w=600', true),
  ('nigerian','Pounded Yam & Egusi','Assorted meat, stockfish, egusi soup.',7000,850,25,'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?q=80&w=600', true),
  ('grills','Suya Platter','Beef suya, onions, tomato, house spice blend.',8500,620,18,'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?q=80&w=600', true),
  ('grills','Mixed Grill Skewers','Chicken, beef and shrimp skewers, chargrilled.',9000,700,22,'https://images.unsplash.com/photo-1544025162-d76694265947?q=80&w=600', false),
  ('seafood','Grilled Catfish Pepper Soup','Whole catfish, uziza pepper soup.',10500,540,25,'https://images.unsplash.com/photo-1544943910-4c1dc44aab44?q=80&w=600', true),
  ('seafood','Prawn & Calamari Platter','Garlic butter prawns, crisp calamari, lemon.',12000,610,20,'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?q=80&w=600', false),
  ('cocktails','Casablanca Signature Cocktail','House gin, hibiscus, ginger, citrus.',5500,190,5,'https://images.unsplash.com/photo-1551538827-9c037cb4f32a?q=80&w=600', true),
  ('beer','Chilled Draft Beer','Ice cold, served by the pint.',2000,210,2,'https://images.unsplash.com/photo-1608270586620-248524c67de9?q=80&w=600', false)
) as v(cat_slug, name, description, price, calories, prep_time, image_url, featured)
join public.categories c on c.slug = v.cat_slug
on conflict do nothing;

insert into public.events (title, description, recurring_day, active) values
  ('Karaoke Night','Private rooms, open till late.','Friday', true),
  ('Live Band','Live music from 9PM.','Saturday', true),
  ('Football Nights','Big Sunday fixtures, VIP seating.','Sunday', true),
  ('Comedy Night','Stand-up & open mic.','Monthly', true)
on conflict do nothing;
