// Postgres access. DATABASE_URL set -> real Postgres (Supabase etc).
// Otherwise an embedded Postgres (PGlite) persisted under .data/pg for local use.
import { Pool } from 'pg';

const SCHEMA = `
create table if not exists orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand_name text,
  brand_color text default '#2563eb',
  logo_url text,
  custom_domain text,
  from_name text,
  from_email text,
  created_at timestamptz default now()
);
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  email text unique not null,
  name text,
  role text default 'owner',
  pw_hash text not null,
  created_at timestamptz default now()
);
create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  name text not null,
  short text unique not null,
  public_key text unique not null,
  address text,
  phone text,
  place_id text,
  color text,
  logo_url text,
  headline text default 'How was your experience?',
  subline text default 'Your feedback helps us and helps other customers.',
  layout text default 'classic',
  created_at timestamptz default now()
);
create table if not exists site_links (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  site text not null,
  url text not null,
  sort int default 0
);
create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  name text,
  email text,
  phone text,
  tags text,
  sms_opt_in boolean default false,
  opted_out boolean default false,
  unsub_token text unique not null,
  created_at timestamptz default now()
);
create table if not exists templates (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  channel text not null default 'email',
  name text default 'Default drip',
  steps jsonb not null default '[]'
);
create table if not exists requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  template_id uuid references templates(id) on delete set null,
  token text unique not null,
  status text default 'queued',
  source text default 'manual',
  created_at timestamptz default now()
);
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references requests(id) on delete cascade,
  step int not null,
  channel text not null,
  subject text,
  body text,
  due_at timestamptz not null,
  status text default 'pending',
  provider text,
  detail text,
  sent_at timestamptz
);
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  request_id uuid references requests(id) on delete set null,
  type text not null,
  site text,
  rating int,
  created_at timestamptz default now()
);
create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  request_id uuid references requests(id) on delete set null,
  rating int,
  name text,
  email text,
  text text,
  testimonial_ok boolean default false,
  status text default 'new',
  notes text,
  created_at timestamptz default now()
);
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  site text not null,
  external_id text,
  rating int not null,
  reviewer text,
  text text,
  reviewed_at date default current_date,
  status text default 'new',
  notes text,
  created_at timestamptz default now(),
  unique (profile_id, site, external_id)
);
alter table profiles add column if not exists rating_type text default 'stars';
alter table profiles add column if not exists positive_min int default 4;
alter table profiles add column if not exists ask_phone boolean default false;
alter table profiles add column if not exists ask_job boolean default false;
alter table profiles add column if not exists job_label text default 'Order or invoice number';
alter table profiles add column if not exists consent_box boolean default false;
alter table profiles add column if not exists show_contact boolean default false;
alter table profiles add column if not exists repeat_days int default 0;
alter table profiles add column if not exists send_method text default 'email';
alter table profiles add column if not exists review_reminder_hours int default 4;
alter table contacts add column if not exists job_id text;
alter table contacts add column if not exists notes text;
alter table feedback add column if not exists phone text;
alter table feedback add column if not exists job_id text;
alter table messages add column if not exists kind text default 'drip';
create table if not exists staff (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  department text,
  active boolean default true,
  created_at timestamptz default now()
);
create table if not exists qr_codes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  code text unique not null,
  label text not null,
  department text,
  employee text,
  created_at timestamptz default now()
);
create table if not exists notification_log (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade,
  kind text,
  to_email text,
  subject text,
  body text,
  provider text,
  detail text,
  created_at timestamptz default now()
);
alter table contacts add column if not exists employee text;
alter table contacts add column if not exists service text;
alter table requests add column if not exists employee text;
alter table requests add column if not exists service text;
alter table events add column if not exists qr_id uuid references qr_codes(id) on delete set null;
alter table messages add column if not exists opened_at timestamptz;
alter table messages add column if not exists clicked_at timestamptz;
alter table orgs add column if not exists cta_bg text default '#2563eb';
alter table orgs add column if not exists cta_text text default '#ffffff';
alter table orgs add column if not exists cta_radius int default 8;
alter table orgs add column if not exists cta_label text default 'Leave a review';
alter table profiles add column if not exists notify_email text;
alter table profiles add column if not exists notify_instant boolean default false;
alter table profiles add column if not exists notify_summary text default 'off';
alter table profiles add column if not exists last_summary_on date;
alter table profiles add column if not exists same_tab boolean default false;
alter table profiles add column if not exists kiosk_key text default substr(md5(random()::text || clock_timestamp()::text), 1, 16);
alter table profiles add column if not exists kiosk_private boolean default false;
alter table profiles add column if not exists kiosk_offer text;
alter table profiles add column if not exists kiosk_fields jsonb default '{"first_name":"optional","last_name":"off","email":"optional","sms":"optional"}';
create index if not exists events_qr_idx on events(qr_id);
create table if not exists automations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  source text not null default 'custom',
  event text,
  token text unique not null,
  enabled boolean default true,
  delay_hours int default 0,
  followups boolean default true,
  match_field text,
  match_value text,
  dedupe_days int default 30,
  created_at timestamptz default now()
);
create table if not exists automation_runs (
  id uuid primary key default gen_random_uuid(),
  automation_id uuid not null references automations(id) on delete cascade,
  status text,
  detail text,
  created_at timestamptz default now()
);
alter table profiles add column if not exists copy_review boolean default true;
create table if not exists scans (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references orgs(id) on delete set null,
  business text,
  contact_email text,
  result jsonb,
  created_at timestamptz default now()
);
`;

type DB = { q: (sql: string, params?: any[]) => Promise<any[]> };

const g = globalThis as any;

async function init(): Promise<DB> {
  let db: DB;
  if (process.env.DATABASE_URL) {
    const ssl = process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false };
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl, max: 5 });
    await pool.query(SCHEMA);
    db = { q: async (sql, p = []) => (await pool.query(sql, p)).rows };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR || './.data/pg';
    (await import('fs')).mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    await lite.exec(SCHEMA);
    db = { q: async (sql, p = []) => (await lite.query(sql, p)).rows as any[] };
  }
  return db;
}

export async function db(): Promise<DB> {
  if (!g.__rd_db) g.__rd_db = init();
  return g.__rd_db;
}

export async function q(sql: string, params: any[] = []) {
  return (await db()).q(sql, params);
}
export async function one(sql: string, params: any[] = []) {
  return (await q(sql, params))[0] || null;
}
