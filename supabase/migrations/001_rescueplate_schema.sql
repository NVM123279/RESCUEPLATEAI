-- RescuePlate AI — Supabase PostgreSQL Schema & Row Level Security
-- 18 core relational tables with UUID primary keys, foreign keys, timestamps, and RLS

create extension if not exists "pgcrypto";

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null check (role in ('donor', 'ngo', 'volunteer', 'admin')),
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists organizations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  role text not null check (role in ('donor', 'ngo', 'volunteer')),
  city text not null default 'Lahore',
  zone text not null,
  address text not null,
  contact_phone text not null,
  verification_status text not null default 'pending_verification' check (verification_status in ('pending_verification', 'verified', 'rejected')),
  business_type text,
  vehicle_type text,
  carrying_capacity_kg numeric(8,2),
  has_insulated_box boolean default false,
  is_available boolean default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists organization_verifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  reviewer_user_id uuid references profiles(id),
  status text not null check (status in ('pending_verification', 'verified', 'rejected')),
  document_urls text[] default '{}',
  notes text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists donations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  donor_org_id uuid not null references organizations(id) on delete cascade,
  created_by_user_id uuid not null references profiles(id),
  title text not null,
  category text not null,
  description text not null default '',
  total_quantity_kg numeric(10,2) not null check (total_quantity_kg > 0),
  allocated_quantity_kg numeric(10,2) not null default 0 check (allocated_quantity_kg >= 0 and allocated_quantity_kg <= total_quantity_kg),
  unit text not null default 'kg',
  prepared_at timestamptz,
  expires_at timestamptz,
  storage_condition text not null,
  temperature_celsius numeric(5,2),
  packaging_type text,
  allergens text[] default '{}',
  pickup_window_start text,
  pickup_window_end text,
  pickup_zone text not null,
  pickup_address text not null,
  photo_urls text[] default '{}',
  is_draft boolean not null default false,
  safety_status text not null default 'PENDING_REVIEW' check (safety_status in ('INFORMATION_REQUIRED', 'PENDING_REVIEW', 'ELIGIBLE', 'REJECTED', 'EXPIRED', 'REQUIRES_HUMAN_REVIEW')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists food_items (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references donations(id) on delete cascade,
  name text not null,
  category text not null,
  quantity_kg numeric(10,2) not null check (quantity_kg > 0),
  unit text not null default 'kg',
  ingredients text,
  allergens text[] default '{}',
  created_at timestamptz not null default now()
);

create table if not exists safety_assessments (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references donations(id) on delete cascade,
  status text not null,
  risk_level text not null check (risk_level in ('low', 'moderate', 'high')),
  deterministic_flags text[] default '{}',
  missing_fields text[] default '{}',
  ai_summary text,
  reviewer_id uuid references profiles(id),
  reviewer_notes text,
  assessed_at timestamptz not null default now()
);

create table if not exists recipient_preferences (
  id uuid primary key default gen_random_uuid(),
  ngo_org_id uuid not null unique references organizations(id) on delete cascade,
  accepted_categories text[] default '{}',
  dietary_restrictions text[] default '{}',
  cold_chain_available boolean not null default false,
  service_zones text[] default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists recipient_capacity (
  id uuid primary key default gen_random_uuid(),
  ngo_org_id uuid not null unique references organizations(id) on delete cascade,
  daily_capacity_kg numeric(10,2) not null default 100 check (daily_capacity_kg >= 0),
  remaining_capacity_kg numeric(10,2) not null default 100 check (remaining_capacity_kg >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists matches (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references donations(id) on delete cascade,
  ngo_org_id uuid not null references organizations(id) on delete cascade,
  allocated_kg numeric(10,2) not null check (allocated_kg > 0),
  match_score integer not null check (match_score between 0 and 100),
  rationale text not null,
  status text not null default 'recommended' check (status in ('recommended', 'accepted', 'rejected', 'expired')),
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists rescue_missions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  donation_id uuid not null references donations(id) on delete cascade,
  match_id uuid references matches(id),
  donor_org_id uuid not null references organizations(id),
  ngo_org_id uuid not null references organizations(id),
  allocated_kg numeric(10,2) not null check (allocated_kg > 0),
  collected_kg numeric(10,2),
  delivered_kg numeric(10,2),
  status text not null default 'PICKUP_PENDING' check (status in ('CREATED', 'AWAITING_RECIPIENT', 'AWAITING_APPROVAL', 'ACCEPTED', 'PICKUP_PENDING', 'PICKUP_ASSIGNED', 'COLLECTED', 'DELIVERED', 'VERIFIED', 'FAILED', 'CANCELLED')),
  pickup_token text not null,
  pickup_token_used boolean not null default false,
  pickup_verified_at timestamptz,
  delivery_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists volunteer_assignments (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references rescue_missions(id) on delete cascade,
  volunteer_user_id uuid not null references profiles(id),
  volunteer_org_id uuid not null references organizations(id),
  status text not null default 'assigned' check (status in ('offered', 'assigned', 'completed', 'cancelled')),
  assigned_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists mission_events (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references rescue_missions(id) on delete cascade,
  status text not null,
  actor_user_id uuid references profiles(id),
  actor_role text not null,
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists delivery_evidence (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references rescue_missions(id) on delete cascade,
  recorded_by_user_id uuid not null references profiles(id),
  delivered_kg numeric(10,2) not null check (delivered_kg > 0),
  evidence_notes text,
  discrepancy_notes text,
  photo_url text,
  verified_by_agent boolean not null default false,
  verification_summary text,
  created_at timestamptz not null default now()
);

create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_name text not null,
  donation_id uuid references donations(id) on delete set null,
  mission_id uuid references rescue_missions(id) on delete set null,
  trigger_reason text not null,
  input_payload jsonb not null default '{}'::jsonb,
  output_payload jsonb not null default '{}'::jsonb,
  tool_calls text[] default '{}',
  status text not null check (status in ('queued', 'running', 'completed', 'awaiting_human_approval', 'failed')),
  retry_count integer not null default 0,
  error_details text,
  human_approved boolean,
  latency_ms integer,
  token_usage integer,
  model text not null default 'gemini-4-hydrogen',
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create table if not exists agent_tasks (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references agent_runs(id) on delete cascade,
  idempotency_key text unique,
  task_type text not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  error_message text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  organization_id uuid references organizations(id) on delete cascade,
  role_target text,
  title text not null,
  message text not null,
  event_type text not null,
  channel text not null default 'in_app' check (channel in ('in_app', 'email', 'whatsapp')),
  delivery_state text not null default 'sent',
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists impact_records (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null unique references rescue_missions(id) on delete cascade,
  donor_org_id uuid not null references organizations(id),
  ngo_org_id uuid not null references organizations(id),
  verified_kg numeric(10,2) not null check (verified_kg > 0),
  city text not null default 'Lahore',
  verified_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references profiles(id),
  actor_role text not null,
  action text not null,
  resource_type text not null,
  resource_id text not null,
  details text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_donations_donor_org on donations(donor_org_id);
create index if not exists idx_donations_safety on donations(safety_status);
create index if not exists idx_missions_status on rescue_missions(status);
create index if not exists idx_agent_runs_status on agent_runs(status);

-- Row Level Security
alter table profiles enable row level security;
alter table organizations enable row level security;
alter table donations enable row level security;
alter table rescue_missions enable row level security;
alter table notifications enable row level security;
alter table agent_runs enable row level security;
alter table audit_logs enable row level security;

create policy "Users can read own profile"
  on profiles for select using (auth.uid() = id);

create policy "Owners can manage own organization"
  on organizations for all using (auth.uid() = owner_user_id);

create policy "Verified NGOs can view eligible donations"
  on donations for select using (
    is_draft = false and safety_status = 'ELIGIBLE' and exists (
      select 1 from organizations o
      where o.owner_user_id = auth.uid() and o.role = 'ngo' and o.verification_status = 'verified'
    )
  );

create policy "Donors can manage own donations"
  on donations for all using (created_by_user_id = auth.uid());

create policy "Admins can view agent runs and audit logs"
  on agent_runs for select using (
    exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
  );

create policy "Admins can view audit logs"
  on audit_logs for select using (
    exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
  );
