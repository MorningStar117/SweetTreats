-- SweetTreats Bakery - Supabase Schema, RLS Policies, Storage & Seed Data
-- Run this script in your Supabase Project -> SQL Editor

create extension if not exists pgcrypto;
create schema if not exists private;

-- 1. PROFILES TABLE
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  phone text not null default '',
  delivery_address text not null default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helper function in private schema so it is not exposed via Data API
create or replace function private.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Trigger to auto-create profile on user signup
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone, delivery_address)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    coalesce(new.raw_user_meta_data ->> 'delivery_address', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure private.handle_new_user();

-- Prevent non-admin users from escalating their own role
create or replace function private.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and not private.is_admin() then
    raise exception 'Only admins can change user roles';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_profile_before_update on public.profiles;
create trigger on_profile_before_update
  before update on public.profiles
  for each row execute procedure private.prevent_role_self_escalation();

-- 2. PRODUCTS TABLE (Cakes, Cake slices, Cupcakes)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  category text not null check (category in ('Cakes', 'Cake slices', 'Cupcakes')),
  price numeric(10, 2) not null check (price >= 0),
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  variants jsonb not null default '[]'::jsonb,
  image_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products
  add column if not exists stock_quantity integer
  check (stock_quantity is null or stock_quantity >= 0);
alter table public.products
  add column if not exists variants jsonb not null default '[]'::jsonb;

create index if not exists idx_products_category on public.products (category);

-- 3. ORDERS & ORDER ITEMS TABLES
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  receipt_number text unique not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null,
  customer_phone text not null default '',
  delivery_address text not null default '',
  payment_method text not null check (payment_method in ('Bank payment', 'Mobile Money', 'Cash')),
  payment_reference text not null default '',
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'cash_on_delivery')),
  order_status text not null default 'pending' check (order_status in ('pending', 'confirmed', 'baking', 'ready', 'delivered', 'cancelled')),
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  delivery_fee numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  notes text not null default '',
  fulfillment_type text not null default 'Delivery' check (fulfillment_type in ('Delivery', 'Pickup')),
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.orders
  add column if not exists fulfillment_type text not null default 'Delivery'
  check (fulfillment_type in ('Delivery', 'Pickup'));
alter table public.orders
  add column if not exists cancelled_at timestamptz;

create index if not exists idx_orders_user_id on public.orders (user_id, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  product_category text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  variant_label text not null default '',
  line_total numeric(10, 2) not null check (line_total >= 0)
);

create index if not exists idx_order_items_order_id on public.order_items (order_id);
alter table public.order_items
  add column if not exists variant_label text not null default '';

create index if not exists idx_order_items_product_id on public.order_items (product_id);

-- 4. ATOMIC CHECKOUT
create or replace function public.place_order(
  p_user_id uuid,
  p_receipt_number text,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_payment_method text,
  p_payment_reference text,
  p_notes text,
  p_delivery_fee numeric,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_subtotal numeric(10, 2) := 0;
  v_total numeric(10, 2);
  v_payment_status text;
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity integer;
  v_line_total numeric(10, 2);
begin
  if (select auth.uid()) is distinct from p_user_id then
    raise exception 'Cannot place an order for another user';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;

  select id into v_order_id
  from public.orders
  where user_id = p_user_id and receipt_number = p_receipt_number;

  if v_order_id is not null then
    return v_order_id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item ->> 'quantity')::integer;

    if v_quantity <= 0 then
      raise exception 'Quantity must be greater than zero';
    end if;

    select * into v_product
    from public.products
    where id = (v_item ->> 'product_id')::uuid
    for update;

    if not found then
      raise exception 'Product no longer exists';
    end if;

    if not v_product.is_available then
      raise exception 'Product is unavailable: %', v_product.name;
    end if;

    if v_product.stock_quantity is not null and v_product.stock_quantity < v_quantity then
      raise exception 'Not enough stock for %', v_product.name;
    end if;

    v_line_total := round(v_product.price * v_quantity, 2);
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  v_total := round(v_subtotal + p_delivery_fee, 2);
  v_payment_status := case when p_payment_method = 'Cash' then 'cash_on_delivery' else 'pending' end;

  insert into public.orders (
    receipt_number, user_id, customer_name, customer_phone, delivery_address,
    payment_method, payment_reference, payment_status, order_status,
    subtotal, delivery_fee, total_amount, notes
  ) values (
    p_receipt_number, p_user_id, btrim(p_customer_name), btrim(p_customer_phone),
    btrim(p_delivery_address), p_payment_method, btrim(p_payment_reference),
    v_payment_status, 'pending', v_subtotal, p_delivery_fee, v_total, btrim(p_notes)
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item ->> 'quantity')::integer;

    select * into v_product
    from public.products
    where id = (v_item ->> 'product_id')::uuid
    for update;

    v_line_total := round(v_product.price * v_quantity, 2);

    insert into public.order_items (
      order_id, product_id, product_name, product_category,
      unit_price, quantity, line_total
    ) values (
      v_order_id, v_product.id, v_product.name, v_product.category,
      v_product.price, v_quantity, v_line_total
    );

    if v_product.stock_quantity is not null then
      update public.products
      set stock_quantity = stock_quantity - v_quantity,
          updated_at = now()
      where id = v_product.id;
    end if;
  end loop;

  return v_order_id;
end;
$$;

revoke all on function public.place_order(uuid, text, text, text, text, text, text, text, numeric, jsonb) from public;
grant execute on function public.place_order(uuid, text, text, text, text, text, text, text, numeric, jsonb) to authenticated;

-- Configurable store settings
create table if not exists public.store_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.store_settings (key, value)
values
  ('delivery_fee', '3.50'::jsonb),
  ('currency', '"ZMW"'::jsonb),
  ('bank_account', '{"name":"SweetTreats Bakery","account":"0123-456-789","bank":"Blossom Trust Bank"}'::jsonb),
  ('mobile_money', '{"merchant_code":"*185*4422#","merchant_name":"SweetTreats"}'::jsonb),
  ('pickup_address', '"SweetTreats Bakery"'::jsonb)
on conflict (key) do nothing;

update public.store_settings
set value = '"ZMW"'::jsonb,
    updated_at = now()
where key = 'currency';

create table if not exists public.order_audit (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.order_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.update_order_lifecycle(
  p_order_id uuid,
  p_order_status text,
  p_payment_status text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old record;
begin
  select * into v_old from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  if not private.is_admin() then
    if p_order_status <> 'cancelled' or v_old.user_id <> auth.uid() then
      raise exception 'Only admins can update this order';
    end if;
  end if;

  if p_order_status not in ('pending','confirmed','baking','ready','delivered','cancelled') then
    raise exception 'Invalid order status';
  end if;

  if p_payment_status is not null and p_payment_status not in ('pending','paid','cash_on_delivery') then
    raise exception 'Invalid payment status';
  end if;

  if p_order_status = 'cancelled' and v_old.order_status <> 'cancelled' then
    update public.products p
    set stock_quantity = p.stock_quantity + oi.quantity,
        updated_at = now()
    from public.order_items oi
    where oi.order_id = p_order_id
      and oi.product_id = p.id
      and p.stock_quantity is not null;
  end if;

  update public.orders
  set order_status = p_order_status,
      payment_status = coalesce(p_payment_status, payment_status),
      cancelled_at = case when p_order_status = 'cancelled' then now() else cancelled_at end
  where id = p_order_id;

  insert into public.order_audit(order_id, actor_id, action, old_value, new_value)
  values (
    p_order_id,
    auth.uid(),
    'lifecycle_update',
    jsonb_build_object('order_status', v_old.order_status, 'payment_status', v_old.payment_status),
    jsonb_build_object('order_status', p_order_status, 'payment_status', coalesce(p_payment_status, v_old.payment_status))
  );

  insert into public.order_notifications(user_id, order_id, title, message)
  values (
    v_old.user_id,
    p_order_id,
    'Order update',
    'Your order #' || v_old.receipt_number || ' is now ' || p_order_status || '.'
  );
end;
$$;

revoke all on function public.update_order_lifecycle(uuid, text, text) from public;
grant execute on function public.update_order_lifecycle(uuid, text, text) to authenticated;

create or replace function public.cancel_own_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.user_id <> auth.uid() then raise exception 'Cannot cancel another customer order'; end if;
  if v_order.order_status in ('baking','ready','delivered','cancelled') then
    raise exception 'This order can no longer be cancelled';
  end if;

  perform public.update_order_lifecycle(p_order_id, 'cancelled', null);
end;
$$;

revoke all on function public.cancel_own_order(uuid) from public;
grant execute on function public.cancel_own_order(uuid) to authenticated;

create or replace function public.set_order_fulfillment(
  p_order_id uuid,
  p_fulfillment_type text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
begin
  if p_fulfillment_type not in ('Delivery', 'Pickup') then
    raise exception 'Invalid fulfillment type';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.user_id <> auth.uid() and not private.is_admin() then
    raise exception 'Cannot update another customer order';
  end if;

  update public.orders
  set fulfillment_type = p_fulfillment_type,
      delivery_address = case when p_fulfillment_type = 'Pickup' then 'Bakery Pickup' else delivery_address end
  where id = p_order_id;
end;
$$;

revoke all on function public.set_order_fulfillment(uuid, text) from public;
grant execute on function public.set_order_fulfillment(uuid, text) to authenticated;

-- 5. ENABLE ROW LEVEL SECURITY
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.store_settings enable row level security;
alter table public.order_audit enable row level security;
alter table public.order_notifications enable row level security;

-- Operational settings and customer notifications
drop policy if exists "Public can read store settings" on public.store_settings;
create policy "Public can read store settings"
  on public.store_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can manage store settings" on public.store_settings;
create policy "Admins can manage store settings"
  on public.store_settings for all
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

drop policy if exists "Users can view own order notifications" on public.order_notifications;
create policy "Users can view own order notifications"
  on public.order_notifications for select
  to authenticated
  using (user_id = auth.uid() or private.is_admin());

drop policy if exists "Users can update own order notifications" on public.order_notifications;
create policy "Users can update own order notifications"
  on public.order_notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Admins can view order audit" on public.order_audit;
create policy "Admins can view order audit"
  on public.order_audit for select
  to authenticated
  using (private.is_admin());

-- Profiles Policies
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or private.is_admin());

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id or private.is_admin())
  with check ((select auth.uid()) = id or private.is_admin());

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

-- Products Policies (Public browse for anon & authenticated, Admin manage)
drop policy if exists "Anyone can view available products" on public.products;
create policy "Anyone can view available products"
  on public.products for select
  to anon, authenticated
  using (is_available = true or private.is_admin());

drop policy if exists "Admins can insert products" on public.products;
create policy "Admins can insert products"
  on public.products for insert
  to authenticated
  with check (private.is_admin());

drop policy if exists "Admins can update products" on public.products;
create policy "Admins can update products"
  on public.products for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

drop policy if exists "Admins can delete products" on public.products;
create policy "Admins can delete products"
  on public.products for delete
  to authenticated
  using (private.is_admin());

-- Orders Policies
drop policy if exists "Users can view own orders" on public.orders;
create policy "Users can view own orders"
  on public.orders for select
  to authenticated
  using ((select auth.uid()) = user_id or private.is_admin());

drop policy if exists "Authenticated users can create own orders" on public.orders;
create policy "Authenticated users can create own orders"
  on public.orders for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders"
  on public.orders for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Order Items Policies
drop policy if exists "Users can view own order items" on public.order_items;
create policy "Users can view own order items"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and (o.user_id = (select auth.uid()) or private.is_admin())
    )
  );

drop policy if exists "Users can insert items for own orders" on public.order_items;
create policy "Users can insert items for own orders"
  on public.order_items for insert
  to authenticated
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = (select auth.uid())
    )
  );

-- 5. STORAGE BUCKET FOR PRODUCT UPLOADS
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Public read access for product images" on storage.objects;
create policy "Public read access for product images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images' and private.is_admin());

drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'product-images' and private.is_admin())
  with check (bucket_id = 'product-images' and private.is_admin());

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images' and private.is_admin());

-- 6. SEED INITIAL BAKERY CATALOG (only if empty)
insert into public.products (name, description, category, price, image_url, is_available)
select * from (
  values
    (
      'Strawberry Velvet Celebration Cake',
      'Three fluffy layers of blush strawberry sponge filled with whipped mascarpone cream and fresh berry compote.',
      'Cakes',
      48.00,
      'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=800&q=80',
      true
    ),
    (
      'Rosewater Vanilla Bean Cake',
      'Delicate Madagascar vanilla cake lightly infused with rosewater, finished with pastel pink Swiss meringue buttercream.',
      'Cakes',
      54.00,
      'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80',
      true
    ),
    (
      'Raspberry White Chocolate Drip Cake',
      'Rich white chocolate cake layered with tart raspberry curd and crowned with glossy pink ganache drips.',
      'Cakes',
      58.00,
      'https://images.unsplash.com/photo-1535141192574-5d4897c12636?auto=format&fit=crop&w=800&q=80',
      true
    ),
    (
      'Pink Champagne Cake Slice',
      'A generous slice of berry-kissed chiffon cake with silky vanilla bean frosting and sugar pearls.',
      'Cake slices',
      7.50,
      'https://images.unsplash.com/photo-1542826438-bd32f43d626f?auto=format&fit=crop&w=800&q=80',
      true
    ),
    (
      'Classic Red Velvet Slice',
      'Moist cocoa-kissed red velvet sponge layered with tangy cream cheese frosting.',
      'Cake slices',
      6.75,
      'https://images.unsplash.com/photo-1586788680434-30d324b2d46f?auto=format&fit=crop&w=800&q=80',
      true
    ),
    (
      'Strawberry Shortcake Slice',
      'Light sponge layered with chantilly cream and sweet macerated strawberries.',
      'Cake slices',
      7.00,
      'https://images.unsplash.com/photo-1464349095431-e9a21285b5f3?auto=format&fit=crop&w=800&q=80',
      true
    ),
    (
      'Blush Buttercream Cupcake (Box of 6)',
      'Six tender vanilla cupcakes swirled high with rose-pink buttercream and edible confetti.',
      'Cupcakes',
      18.00,
      'https://images.unsplash.com/photo-1576618148400-f54bed99fcfd?auto=format&fit=crop&w=800&q=80',
      true
    ),
    (
      'Salted Caramel Pink Swirl Cupcake',
      'Single-serve chocolate cupcake filled with warm salted caramel and topped with strawberry cream.',
      'Cupcakes',
      4.25,
      'https://images.unsplash.com/photo-1587668178277-295251f900ce?auto=format&fit=crop&w=800&q=80',
      true
    ),
    (
      'Lemon Berry Blossom Cupcake',
      'Zesty lemon cupcake with a hidden raspberry center and whipped berry frosting.',
      'Cupcakes',
      4.50,
      'https://images.unsplash.com/photo-1614707267537-b85aaf00c4b7?auto=format&fit=crop&w=800&q=80',
      true
    )
) as seed(name, description, category, price, image_url, is_available)
where not exists (select 1 from public.products limit 1);

-- 7. PROMOTE AN ACCOUNT TO ADMIN:
-- After signing up in the app, run this in SQL Editor with your email:
-- update public.profiles set role = 'admin' where email = 'your-admin@example.com';
