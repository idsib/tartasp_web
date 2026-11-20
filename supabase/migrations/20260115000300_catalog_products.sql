-- =============================================================================
-- Pasteleria Manager - 0003: catalog (categories, products, recipes)
-- =============================================================================
-- `products` are sellable finished goods. `ingredients` are raw materials with
-- stock control. Two tables, not one, because they have disjoint semantics:
-- a product has a sale price and a recipe; an ingredient has a purchase cost
-- and a stock unit. Forcing them into one table creates nullable columns for
-- exactly one of the two cases forever.
-- =============================================================================

create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  slug       text not null unique,
  parent_id  uuid references public.categories (id) on delete set null,
  sort_order int not null default 0,
  icon       text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index categories_parent_idx on public.categories (parent_id);

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  sku             citext not null unique,
  name            text not null,
  description     text,
  category_id     uuid references public.categories (id) on delete set null,
  kind            public.product_kind not null default 'cake',
  price           bigint not null default 0 check (price >= 0),
  tax_rate        numeric(5,2) not null default 10.00 check (tax_rate >= 0 and tax_rate <= 100),
  batch_size      numeric(14,3) not null default 1 check (batch_size > 0),
  -- No FK here: circular with recipes.product_id (which references products);
  -- referential integrity is enforced by the app layer until a dedicated
  -- migration introduces deferred constraints.
  active_recipe_id uuid,
  image_url       text,
  needs_cold_chain boolean not null default false,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index products_category_idx on public.products (category_id);
create index products_name_trgm_idx on public.products using gin (name gin_trgm_ops);

create table public.ingredients (
  id          uuid primary key default gen_random_uuid(),
  sku         citext not null unique,
  name        text not null,
  category_id uuid references public.categories (id) on delete set null,
  unit        public.unit_of_measure not null default 'kg',
  unit_cost   bigint not null default 0 check (unit_cost >= 0),
  min_stock   numeric(14,3) not null default 0 check (min_stock >= 0),
  barcode     text unique,
  storage_note text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index ingredients_category_idx on public.ingredients (category_id);
create index ingredients_barcode_idx on public.ingredients (barcode);
create index ingredients_name_trgm_idx on public.ingredients using gin (name gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- Recipes: versioned bill of materials. An order keeps the recipe version it
-- was priced against, so a price change never silently reprices past orders.
-- -----------------------------------------------------------------------------

create table public.recipes (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products (id) on delete cascade,
  name           text not null,
  version        int not null default 1,
  yield_quantity numeric(14,3) not null check (yield_quantity > 0),
  yield_unit     public.unit_of_measure not null default 'unit',
  prep_minutes   int check (prep_minutes >= 0),
  instructions   text[],
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  unique (product_id, version)
);

create index recipes_product_idx on public.recipes (product_id);

create table public.recipe_lines (
  id            uuid primary key default gen_random_uuid(),
  recipe_id     uuid not null references public.recipes (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity      numeric(14,3) not null check (quantity > 0),
  unit          public.unit_of_measure not null,
  waste_percent numeric(5,2) not null default 0 check (waste_percent >= 0 and waste_percent <= 100),
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index recipe_lines_recipe_idx on public.recipe_lines (recipe_id);
create index recipe_lines_ingredient_idx on public.recipe_lines (ingredient_id);

-- -----------------------------------------------------------------------------
-- Only one active recipe per product. Partial unique index: the cheapest way
-- in PostgreSQL to express "unique among rows matching a condition".
-- -----------------------------------------------------------------------------

create unique index recipes_one_active_per_product
  on public.recipes (product_id) where is_active;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.ingredients enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_lines enable row level security;

create policy catalog_read on public.categories
  for select to authenticated using (public.has_permission('catalog.read'));
create policy catalog_write on public.categories
  for all to authenticated
  using (public.has_permission('catalog.write'))
  with check (public.has_permission('catalog.write'));

create policy products_read on public.products
  for select to authenticated using (public.has_permission('catalog.read'));
create policy products_write on public.products
  for all to authenticated
  using (public.has_permission('catalog.write'))
  with check (public.has_permission('catalog.write'));

create policy ingredients_read on public.ingredients
  for select to authenticated using (public.has_permission('catalog.read'));
create policy ingredients_write on public.ingredients
  for all to authenticated
  using (public.has_permission('catalog.write'))
  with check (public.has_permission('catalog.write'));

create policy recipes_read on public.recipes
  for select to authenticated using (public.has_permission('catalog.read'));
create policy recipes_write on public.recipes
  for all to authenticated
  using (public.has_permission('catalog.write'))
  with check (public.has_permission('catalog.write'));

create policy recipe_lines_read on public.recipe_lines
  for select to authenticated using (public.has_permission('catalog.read'));
create policy recipe_lines_write on public.recipe_lines
  for all to authenticated
  using (public.has_permission('catalog.write'))
  with check (public.has_permission('catalog.write'));

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create trigger ingredients_set_updated_at
  before update on public.ingredients
  for each row execute function public.set_updated_at();

create trigger recipes_set_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

create trigger recipe_lines_set_updated_at
  before update on public.recipe_lines
  for each row execute function public.set_updated_at();
