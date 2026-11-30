-- LAST WALK MVP v2 additive migration.
-- Lock order used by every transaction below:
--   ai_settings -> usage_global_daily -> usage_daily -> profiles -> pets -> memories/generations rows.

-- 1. Profiles and account state -------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(btrim(display_name)) between 1 and 40),
  account_status text not null default 'active' check (account_status in ('active','deleting')),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Prototype users existed before onboarding; treat them as already onboarded.
insert into public.profiles(user_id,onboarded_at) select id, now() from auth.users on conflict do nothing;

create function public.last_walk_new_user() returns trigger language plpgsql security definer
  set search_path = '' as $$
begin
  insert into public.profiles(user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke all on function public.last_walk_new_user() from public, anon, authenticated;
create trigger last_walk_profile_on_signup after insert on auth.users
  for each row execute function public.last_walk_new_user();
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_last_walk();

create function public.last_walk_active(p_user uuid, p_lock text default null) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_user is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_lock = 'update' then
    perform 1 from public.profiles where user_id=p_user and account_status='active' for update;
  elsif p_lock = 'share' then
    perform 1 from public.profiles where user_id=p_user and account_status='active' for share;
  else
    perform 1 from public.profiles where user_id=p_user and account_status='active';
  end if;
  if not found then raise exception 'ACCOUNT_INACTIVE'; end if;
end;
$$;

-- 2. Pet profile extension -----------------------------------------------------------------
alter table public.pets drop constraint pets_traits_check;
alter table public.pets add constraint pets_traits_check check (char_length(traits) <= 500);
alter table public.pets
  add column birth_date date,
  add column adoption_date date,
  add column memorial_date date,
  add column sex text check (sex in ('male','female','unknown')),
  add column life_status text not null default 'undisclosed' check (life_status in ('living','deceased','undisclosed')),
  add column appearance_notes text check (char_length(appearance_notes) <= 500),
  add column representative_generation_id uuid,
  -- Derived from the prototype flag so the two states can never disagree.
  add column deletion_state text generated always as (case when deleting then 'deleting' else 'active' end) stored;
alter table public.pets add constraint pets_memorial_requires_deceased
  check (memorial_date is null or life_status = 'deceased');
alter table public.pets add constraint pets_dates_range check (
  (birth_date is null or birth_date >= date '1950-01-01') and
  (adoption_date is null or adoption_date >= date '1950-01-01') and
  (memorial_date is null or memorial_date >= date '1950-01-01'));
alter table public.pets add constraint pets_rep_generation_fk
  foreign key (representative_generation_id,id,user_id) references public.generations(id,pet_id,user_id)
  on delete set null (representative_generation_id);
create index pets_rep_idx on public.pets(representative_generation_id) where representative_generation_id is not null;

-- 3. Generation request hash and mode ------------------------------------------------------
alter table public.generations add column request_hash text;
update public.generations set request_hash = encode(sha256(convert_to(request_payload::text,'UTF8')),'hex');
-- The hash is always derived from the canonical jsonb payload, whoever writes the row.
create function public.last_walk_request_hash() returns trigger language plpgsql
  set search_path = '' as $$
begin
  new.request_hash := encode(sha256(convert_to(new.request_payload::text,'UTF8')),'hex');
  return new;
end;
$$;
revoke all on function public.last_walk_request_hash() from public, anon, authenticated;
create trigger generations_request_hash before insert or update of request_payload on public.generations
  for each row execute function public.last_walk_request_hash();
alter table public.generations alter column request_hash set not null;
alter table public.generations add constraint generations_request_hash_check check (request_hash ~ '^[a-f0-9]{64}$');
alter table public.generations add column mode text generated always as
  (case when provider = 'mock' then 'mock' else 'real' end) stored;
create index generations_admin_idx on public.generations(created_at desc, id desc);
create index generations_status_idx on public.generations(status, created_at);

-- 4. Consent withdrawal ----------------------------------------------------------------------
alter table public.consents add column withdrawn_at timestamptz;
alter table public.consents add constraint consents_withdrawn_after check (withdrawn_at is null or withdrawn_at >= accepted_at);

-- 5. Memories and letters --------------------------------------------------------------------
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null default '' check (char_length(body) <= 3000),
  event_date date check (event_date is null or event_date >= date '1950-01-01'),
  version integer not null default 1 check (version > 0),
  status text not null default 'draft' check (status in ('draft','ready','deleting')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,pet_id,user_id),
  foreign key (pet_id,user_id) references public.pets(id,user_id)
);
create table public.memory_media (
  id uuid primary key,
  memory_id uuid not null,
  pet_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  thumbnail_path text unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  byte_size bigint not null check (byte_size > 0),
  thumbnail_size bigint not null default 0 check (thumbnail_size >= 0),
  width integer not null check (width between 1 and 1600),
  height integer not null check (height between 1 and 1600),
  state text not null default 'staged' check (state in ('staged','ready','deleting')),
  position integer check (position between 0 and 4),
  created_at timestamptz not null default now(),
  unique(memory_id,position) deferrable initially deferred,
  foreign key (memory_id,pet_id,user_id) references public.memories(id,pet_id,user_id),
  check ((state = 'ready') = (position is not null)),
  check (storage_path = user_id::text || '/' || pet_id::text || '/' || memory_id::text || '/' || id::text || '.webp'),
  check (thumbnail_path is null or thumbnail_path = user_id::text || '/' || pet_id::text || '/' || memory_id::text || '/' || id::text || '.webp')
);
create table public.letters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  written_on date not null check (written_on >= date '1950-01-01'),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (pet_id,user_id) references public.pets(id,user_id)
);
create index memories_timeline_idx on public.memories(user_id,pet_id,event_date desc nulls last,id desc);
create index memories_user_idx on public.memories(user_id,event_date desc nulls last,id desc);
create index memories_pet_fk_idx on public.memories(pet_id,user_id);
create index memory_media_parent_idx on public.memory_media(memory_id);
create index memory_media_user_idx on public.memory_media(user_id);
create index memory_media_staged_idx on public.memory_media(created_at) where state <> 'ready';
create index letters_list_idx on public.letters(user_id,pet_id,written_on desc,id desc);
create index letters_user_idx on public.letters(user_id,written_on desc,id desc);
create index letters_pet_fk_idx on public.letters(pet_id,user_id);
create trigger memories_touch before update on public.memories for each row execute function public.touch_last_walk();
create trigger letters_touch before update on public.letters for each row execute function public.touch_last_walk();

-- 6. AI operations, pricing, usage ledger ----------------------------------------------------
create table public.ai_settings (
  id integer primary key check (id = 1),
  user_daily_limit integer not null check (user_daily_limit between 0 and 100000),
  global_daily_limit integer not null check (global_daily_limit between 0 and 1000000),
  daily_budget_usd numeric(14,6) check (daily_budget_usd is null or daily_budget_usd >= 0),
  enabled boolean not null default true,
  version integer not null default 1 check (version > 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.ai_settings(id,user_daily_limit,global_daily_limit,daily_budget_usd,enabled)
  values (1,5,30,null,true) on conflict do nothing;

create table public.ai_pricing (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('openai')),
  model text not null check (char_length(model) between 1 and 120),
  version text not null check (char_length(version) between 1 and 40),
  unit_config jsonb not null check (jsonb_typeof(unit_config) = 'object'
    and (unit_config->>'maxRequestUsd') ~ '^[0-9]+(\.[0-9]{1,6})?$'),
  source_url text not null check (source_url ~ '^https://'),
  checked_on date not null,
  effective_from timestamptz not null,
  created_at timestamptz not null default now(),
  unique(provider,model,version)
);

create table public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid unique references public.generations(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  day date not null,
  mode text not null check (mode in ('real','mock')),
  provider text not null,
  model text not null,
  pricing_version text,
  reserved_usd numeric(14,6) not null default 0 check (reserved_usd >= 0),
  estimated_usd numeric(14,6) check (estimated_usd >= 0),
  actual_usd numeric(14,6) check (actual_usd >= 0),
  billing_state text not null check (billing_state in ('reserved','estimated','confirmed','unknown','not_charged')),
  over_reserve boolean not null default false,
  over_reserve_acknowledged boolean not null default false,
  provider_request_id text check (char_length(provider_request_id) <= 200),
  input_tokens integer check (input_tokens >= 0),
  input_image_tokens integer check (input_image_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (billing_state <> 'confirmed' or actual_usd is not null),
  check (mode = 'real' or billing_state = 'not_charged')
);
create index ai_usage_day_idx on public.ai_usage_events(day, mode);
create index ai_usage_user_idx on public.ai_usage_events(user_id);
create index ai_usage_overrun_idx on public.ai_usage_events(id) where over_reserve and not over_reserve_acknowledged;
create trigger ai_usage_touch before update on public.ai_usage_events for each row execute function public.touch_last_walk();
-- Prototype rows have no reliable cost basis: keep them visible as unpriced, never as zero spend.
insert into public.ai_usage_events(generation_id,user_id,day,mode,provider,model,pricing_version,reserved_usd,
    billing_state,provider_request_id,created_at)
  select id,user_id,(created_at at time zone 'UTC')::date,mode,provider,model,null,0,
    case when mode = 'mock' then 'not_charged' else 'unknown' end,provider_request_id,created_at
  from public.generations on conflict do nothing;

create table public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','operator')),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  target_type text not null check (char_length(target_type) between 1 and 40),
  target_id text check (char_length(target_id) <= 80),
  sanitized_details jsonb not null default '{}' check (jsonb_typeof(sanitized_details) = 'object'),
  created_at timestamptz not null default now()
);
create index admin_audit_created_idx on public.admin_audit_logs(created_at desc);
create index admin_audit_actor_idx on public.admin_audit_logs(actor_id);

-- 7. Privacy jobs -------------------------------------------------------------------------------
create table public.deletion_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  scope text not null check (scope in ('account','pet','generation','memory','photo')),
  target_id uuid,
  status text not null default 'queued' check (status in ('queued','running','failed','succeeded')),
  phase text not null default 'queued' check (char_length(phase) <= 40),
  attempts integer not null default 0 check (attempts >= 0),
  error_code text check (char_length(error_code) <= 80),
  receipt_hash text unique check (receipt_hash ~ '^[a-f0-9]{64}$'),
  receipt_expires_at timestamptz,
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index deletion_jobs_one_account_idx on public.deletion_jobs(user_id)
  where scope = 'account' and status <> 'succeeded';
create index deletion_jobs_user_idx on public.deletion_jobs(user_id);
create trigger deletion_jobs_touch before update on public.deletion_jobs for each row execute function public.touch_last_walk();
-- Server-only object manifest; rows are removed once the job completes.
create table public.deletion_manifest (
  job_id uuid not null references public.deletion_jobs(id) on delete cascade,
  bucket text not null check (bucket in ('pet-originals','pet-generations','memory-media','memory-thumbnails','user-exports')),
  path text not null,
  removed boolean not null default false,
  primary key (job_id,bucket,path)
);

create table public.export_jobs (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','running','failed','succeeded')),
  expires_at timestamptz not null default now() + interval '24 hours',
  output_path text unique check (output_path is null or output_path = user_id::text || '/' || id::text || '.json'),
  byte_size bigint check (byte_size >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'succeeded' or output_path is not null)
);
create index export_jobs_user_idx on public.export_jobs(user_id, created_at desc);
create index export_jobs_expiry_idx on public.export_jobs(expires_at);
create trigger export_jobs_touch before update on public.export_jobs for each row execute function public.touch_last_walk();

create table public.rate_limits (
  key text primary key check (char_length(key) <= 120),
  window_start timestamptz not null,
  hits integer not null check (hits >= 0)
);

-- 8. Row level security and grants -----------------------------------------------------------
do $$
declare name text;
begin
  foreach name in array array['profiles','memories','memory_media','letters','ai_settings','ai_pricing',
    'ai_usage_events','admin_roles','admin_audit_logs','deletion_jobs','deletion_manifest','export_jobs','rate_limits'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on table public.%I from public, anon, authenticated', name);
    execute format('grant select, insert, update, delete on table public.%I to service_role', name);
  end loop;
  -- Existing direct reads now also require an active account.
  foreach name in array array['pets','pet_photos','generations','generation_inputs','consents','generation_feedback'] loop
    execute format('drop policy %I on public.%I', name || '_select_own', name);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id and exists ('
      'select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.account_status = ''active''))',
      name || '_select_own', name);
  end loop;
  -- Policies are defined for the user-owned tables but no direct grant is issued: the MVP reads them
  -- through authenticated server APIs only.
  foreach name in array array['memories','memory_media','letters'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id and exists ('
      'select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.account_status = ''active''))',
      name || '_select_own', name);
  end loop;
end;
$$;
grant select (user_id,display_name,account_status,onboarded_at,created_at) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
-- New pet columns follow the existing table-level grant; the representative id is a public field of the pet.

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
  ('memory-media','memory-media',false,4194304,array['image/webp']),
  ('memory-thumbnails','memory-thumbnails',false,1048576,array['image/webp']),
  ('user-exports','user-exports',false,52428800,array['application/json'])
on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

-- 9. JSON presenters ---------------------------------------------------------------------------
create or replace function public.last_walk_pet(p_id uuid, p_user uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id',p.id,'name',p.name,'breed',p.breed,'traits',p.traits,'deleting',p.deleting,
    'deletionState',p.deletion_state,'birthDate',p.birth_date,'adoptionDate',p.adoption_date,
    'memorialDate',p.memorial_date,'sex',p.sex,'lifeStatus',p.life_status,'appearanceNotes',p.appearance_notes,
    'createdAt',p.created_at,
    'representative',(select jsonb_build_object('id',g.id,'path',g.output_path,'provider',g.provider,
        'styleName',s.name,'createdAt',g.created_at)
      from public.generations g join public.styles s on s.id=g.style_id
      where g.id=p.representative_generation_id and g.pet_id=p.id and g.user_id=p_user
        and g.status='succeeded' and not p.deleting),
    'photos',coalesce((select jsonb_agg(jsonb_build_object('id',ph.id,'width',ph.width,
      'height',ph.height,'deleting',ph.deleting,'path',case when not ph.deleting then ph.storage_path end)
      order by ph.created_at,ph.id)
      from public.pet_photos ph where ph.pet_id=p.id and ph.user_id=p_user),'[]'))
  from public.pets p where p.id=p_id and p.user_id=p_user
$$;

create or replace function public.last_walk_generation(p_id uuid, p_user uuid, p_detail boolean) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id',g.id,'petId',g.pet_id,'petName',p.name,'styleId',g.style_id,
    'styleName',s.name,'parentId',g.parent_id,'status',g.status,'options',g.options,
    'provider',g.provider,'model',g.model,'mode',g.mode,'errorCode',g.error_code,'createdAt',g.created_at,
    'isRepresentative',p.representative_generation_id is not distinct from g.id,
    'outputPath',case when g.status='succeeded' and not p.deleting then g.output_path end,
    'photos',case when p_detail and g.status<>'deleting' and not p.deleting then
      coalesce((select jsonb_agg(jsonb_build_object('id',ph.id,'width',ph.width,'height',ph.height,
        'path',ph.storage_path) order by i.position)
        from public.generation_inputs i join public.pet_photos ph on ph.id=i.photo_id
        where i.generation_id=g.id and i.user_id=p_user and not ph.deleting),'[]') else '[]'::jsonb end,
    'feedback', case when p_detail then (select jsonb_build_object('similarity',f.similarity,
      'styleScore',f.style_score,'note',f.note) from public.generation_feedback f
      where f.generation_id=g.id and f.user_id=p_user) end)
  from public.generations g join public.pets p on p.id=g.pet_id
  join public.styles s on s.id=g.style_id where g.id=p_id and g.user_id=p_user
$$;

create function public.last_walk_storage_used(p_user uuid) returns bigint
language sql stable security invoker set search_path = '' as $$
  select coalesce((select sum(byte_size) from public.pet_photos where user_id=p_user),0)
    + coalesce((select sum(byte_size + thumbnail_size) from public.memory_media where user_id=p_user),0)
$$;

create function public.last_walk_profile(p_user uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('userId',pr.user_id,'displayName',pr.display_name,'accountStatus',pr.account_status,
    'onboardedAt',pr.onboarded_at,'createdAt',pr.created_at,
    'adminRole',(select a.role from public.admin_roles a where a.user_id=pr.user_id and a.enabled),
    'petCount',(select count(*) from public.pets where user_id=pr.user_id and not deleting),
    'storageBytes',public.last_walk_storage_used(pr.user_id))
  from public.profiles pr where pr.user_id=p_user
$$;


create function public.last_walk_consent_active(p_user uuid, p_version text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.consents where user_id=p_user and policy_version=p_version
    and scope='pet-image-edit' and withdrawn_at is null)
$$;

create function public.last_walk_spent(p_day date) returns numeric
language sql stable security invoker set search_path = '' as $$
  -- Confirmed amounts where known, otherwise the conservative reservation ceiling.
  select coalesce(sum(case billing_state when 'confirmed' then actual_usd when 'not_charged' then 0
    else greatest(reserved_usd, coalesce(estimated_usd,0)) end),0)
  from public.ai_usage_events where day=p_day and mode='real'
$$;

-- 10. Main RPC (replaces v1, keeps every v1 action) --------------------------------------------
create or replace function public.last_walk(p_action text, p_user uuid, p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p_data->>'id')::uuid;
  v_pet_id uuid := (p_data->>'petId')::uuid;
  v_style_id uuid := (p_data->>'styleId')::uuid;
  v_parent_id uuid := (p_data->>'parentId')::uuid;
  v_day date := (now() at time zone 'UTC')::date;
  v_text text;
  v_generation public.generations%rowtype;
  v_pet public.pets%rowtype;
  v_style public.styles%rowtype;
  v_photo public.pet_photos%rowtype;
  v_settings public.ai_settings%rowtype;
  v_pricing public.ai_pricing%rowtype;
  v_result jsonb;
  v_paths jsonb;
  v_gen_ids uuid[];
  v_photo_ids uuid[];
  v_payload jsonb;
  v_hash text;
  v_global_count integer;
  v_user_count integer;
  v_mode text;
  v_reserved numeric(14,6);
  v_estimate numeric(14,6);
begin
  if p_action='recover_list' then
    return coalesce((select jsonb_agg(to_jsonb(r)) from (
      select id, user_id, pet_id, status from public.generations
      where (v_id is null or id=v_id) and ((status='running' and lease_until<now()) or status='unknown')
      order by (status='running') desc, created_at limit 200
    ) r),'[]');
  elsif p_action='cleanup_check' then
    return to_jsonb(exists(select 1 from public.pet_photos where storage_path=p_data->>'path'));
  end if;

  if p_user is null then raise exception 'UNAUTHENTICATED'; end if;

  case p_action
    when 'me' then
      perform public.last_walk_active(p_user);
      return public.last_walk_profile(p_user);
    when 'me_update' then
      perform public.last_walk_active(p_user,'update');
      update public.profiles set
        display_name = case when p_data ? 'displayName' then nullif(btrim(p_data->>'displayName'),'') else display_name end,
        onboarded_at = case when not p_data ? 'onboarded' then onboarded_at
          when (p_data->>'onboarded')::boolean then coalesce(onboarded_at,now()) else null end
      where user_id=p_user;
      return public.last_walk_profile(p_user);
    when 'storage_usage' then
      perform public.last_walk_active(p_user);
      return to_jsonb(public.last_walk_storage_used(p_user));
    when 'pets' then
      perform public.last_walk_active(p_user);
      return coalesce((select jsonb_agg(public.last_walk_pet(p.id,p_user) order by p.created_at desc,p.id desc)
        from public.pets p where p.user_id=p_user),'[]');
    when 'pet' then
      perform public.last_walk_active(p_user);
      v_result := public.last_walk_pet(v_id,p_user);
    when 'pet_add' then
      perform public.last_walk_active(p_user,'share');
      insert into public.pets(user_id,name,breed,traits,birth_date,adoption_date,memorial_date,sex,life_status,appearance_notes)
      values (p_user,p_data->>'name',nullif(p_data->>'breed',''),nullif(p_data->>'traits',''),
        (p_data->>'birthDate')::date,(p_data->>'adoptionDate')::date,(p_data->>'memorialDate')::date,
        nullif(p_data->>'sex',''),coalesce(nullif(p_data->>'lifeStatus',''),'undisclosed'),
        nullif(p_data->>'appearanceNotes',''))
      returning id into v_id;
      return public.last_walk_pet(v_id,p_user);
    when 'styles', 'history_styles' then
      perform public.last_walk_active(p_user);
      return coalesce((select jsonb_agg(jsonb_build_object('id',id,'slug',slug,'version',version,
        'name',name,'description',description,'hasReferences',cardinality(reference_paths)>0)
        order by case slug when 'npc' then 1 when 'storybook' then 2 when 'soft-3d' then 3 else 4 end,slug,version desc)
        from public.styles s where enabled or (p_action='history_styles' and exists (
          select 1 from public.generations g where g.style_id=s.id and g.user_id=p_user
        ))),'[]');
    when 'style_prompt' then
      perform public.last_walk_active(p_user);
      select to_jsonb(s) into v_result from public.styles s where s.id=v_style_id;
    when 'consent' then
      perform public.last_walk_active(p_user,'update');
      insert into public.consents(user_id,policy_version,scope)
        values(p_user,p_data->>'policyVersion','pet-image-edit')
        on conflict (user_id,policy_version,scope) do update set accepted_at=now(), withdrawn_at=null
        where public.consents.withdrawn_at is not null;
      return '{"accepted":true}'::jsonb;
    when 'consent_withdraw' then
      -- Same profile lock as reservation, so a withdrawal and a reservation are strictly ordered.
      perform public.last_walk_active(p_user,'update');
      update public.consents set withdrawn_at=now() where user_id=p_user and withdrawn_at is null;
      return '{"withdrawn":true}'::jsonb;
    when 'consent_status' then
      perform public.last_walk_active(p_user);
      return coalesce((select jsonb_agg(jsonb_build_object('policyVersion',policy_version,'scope',scope,
        'acceptedAt',accepted_at,'withdrawnAt',withdrawn_at) order by accepted_at desc)
        from public.consents where user_id=p_user),'[]');
    when 'history' then
      perform public.last_walk_active(p_user);
      return coalesce((select jsonb_agg(public.last_walk_generation(r.id,p_user,false)
        order by r.created_at desc,r.id desc) from (
        select id,created_at from public.generations where user_id=p_user
          and (p_data->>'status' is null or status=p_data->>'status')
          and (v_style_id is null or style_id=v_style_id)
          and (v_pet_id is null or pet_id=v_pet_id)
          and (p_data->>'cursor' is null or (created_at,id)<
            ((p_data->>'cursor')::timestamptz,(p_data->>'beforeId')::uuid))
        order by created_at desc,id desc limit 21
      ) r),'[]');
    when 'generation' then
      perform public.last_walk_active(p_user);
      v_result := public.last_walk_generation(v_id,p_user,true);
    when 'photo_file' then
      perform public.last_walk_active(p_user);
      select to_jsonb(ph.storage_path) into v_result from public.pet_photos ph
        join public.pets p on p.id=ph.pet_id
        where ph.id=v_id and ph.user_id=p_user and not ph.deleting and not p.deleting;
    when 'output_file' then
      perform public.last_walk_active(p_user);
      select to_jsonb(g.output_path) into v_result from public.generations g
        join public.pets p on p.id=g.pet_id
        where g.id=v_id and g.user_id=p_user and g.status='succeeded' and not p.deleting;
    else null;
  end case;

  if p_action in ('pet','style_prompt','generation','photo_file','output_file') then
    if v_result is null then raise exception 'NOT_FOUND'; end if;
    return v_result;
  end if;

  if p_action='reserve' then
    v_payload := p_data->'payload';
    v_hash := encode(sha256(convert_to(v_payload::text,'UTF8')),'hex');
    select * into v_settings from public.ai_settings where id=1 for share;
    if not found then raise exception 'UNAVAILABLE'; end if;
    insert into public.usage_global_daily(day) values(v_day) on conflict do nothing;
    select attempts into v_global_count from public.usage_global_daily where day=v_day for update;
    insert into public.usage_daily(day,user_id) values(v_day,p_user) on conflict do nothing;
    select attempts into v_user_count from public.usage_daily where day=v_day and user_id=p_user for update;

    select * into v_generation from public.generations
      where user_id=p_user and request_key=(p_data->>'requestKey')::uuid;
    if found then
      if v_generation.request_hash is distinct from v_hash or v_generation.request_payload is distinct from v_payload then
        raise exception 'CONFLICT';
      end if;
      return jsonb_build_object('id',v_generation.id,'status',v_generation.status);
    end if;
  end if;

  if p_action in ('pet_update','pet_delete_begin','pet_delete_finish','representative_set') then
    v_pet_id := v_id;
  elsif p_action in ('photo_delete_begin','photo_delete_finish') then
    select pet_id into v_pet_id from public.pet_photos where id=v_id and user_id=p_user;
  elsif p_action in ('claim','finalize','generation_delete_begin','generation_delete_finish','feedback','recover_one') then
    select pet_id into v_pet_id from public.generations where id=v_id and user_id=p_user;
  end if;

  -- Execution results and operator recovery must be recordable even while an account is being deleted.
  if p_action not in ('finalize','recover_one') then
    perform public.last_walk_active(p_user, case when p_action='photo_add' then 'update' else 'share' end);
  end if;

  select * into v_pet from public.pets where id=v_pet_id and user_id=p_user for update;
  if not found then
    if p_action in ('pet_delete_finish','generation_delete_finish','photo_delete_finish') then return 'null'; end if;
    raise exception 'NOT_FOUND';
  end if;
  if v_pet.deleting and p_action not in
     ('pet_delete_begin','pet_delete_finish','generation_delete_finish','photo_delete_finish','finalize','recover_one') then
    raise exception 'BUSY';
  end if;

  case p_action
    when 'pet_update' then
      update public.pets set name=p_data->>'name',breed=nullif(p_data->>'breed',''),
        traits=nullif(p_data->>'traits',''),
        birth_date=case when p_data ? 'birthDate' then (p_data->>'birthDate')::date else birth_date end,
        adoption_date=case when p_data ? 'adoptionDate' then (p_data->>'adoptionDate')::date else adoption_date end,
        memorial_date=case when p_data ? 'memorialDate' then (p_data->>'memorialDate')::date else memorial_date end,
        sex=case when p_data ? 'sex' then nullif(p_data->>'sex','') else sex end,
        life_status=case when p_data ? 'lifeStatus' then coalesce(nullif(p_data->>'lifeStatus',''),'undisclosed') else life_status end,
        appearance_notes=case when p_data ? 'appearanceNotes' then nullif(p_data->>'appearanceNotes','') else appearance_notes end
        where id=v_pet_id and user_id=p_user;
      return public.last_walk_pet(v_pet_id,p_user);
    when 'representative_set' then
      v_id := (p_data->>'generationId')::uuid;
      if v_id is not null and not exists(select 1 from public.generations where id=v_id and pet_id=v_pet_id
          and user_id=p_user and status='succeeded') then
        raise exception 'NOT_FOUND';
      end if;
      update public.pets set representative_generation_id=v_id where id=v_pet_id and user_id=p_user;
      return public.last_walk_pet(v_pet_id,p_user);
    when 'photo_add' then
      if (select count(*) from public.pet_photos where pet_id=v_pet_id and user_id=p_user) >= 3 then
        raise exception 'PHOTO_LIMIT';
      end if;
      if public.last_walk_storage_used(p_user) + (p_data->>'size')::bigint > (p_data->>'storageLimit')::bigint then
        raise exception 'STORAGE_LIMIT';
      end if;
      insert into public.pet_photos(id,user_id,pet_id,storage_path,mime_type,byte_size,width,height)
      values(v_id,p_user,v_pet_id,p_data->>'path','image/webp',(p_data->>'size')::int,
        (p_data->>'width')::int,(p_data->>'height')::int) returning * into v_photo;
      return jsonb_build_object('id',v_id,'width',v_photo.width,'height',v_photo.height,'path',v_photo.storage_path);
    when 'reserve' then
      if not v_settings.enabled or exists(select 1 from public.ai_usage_events
          where over_reserve and not over_reserve_acknowledged) then
        raise exception 'PAUSED';
      end if;
      if not public.last_walk_consent_active(p_user,p_data->>'policyVersion') then
        raise exception 'CONSENT';
      end if;
      select * into v_style from public.styles where id=v_style_id and enabled for share;
      if not found then raise exception 'NOT_FOUND'; end if;
      if v_parent_id is not null and not exists (select 1 from public.generations
          where id=v_parent_id and pet_id=v_pet_id and user_id=p_user and status in ('succeeded','failed')) then
        raise exception 'NOT_FOUND';
      end if;
      select array_agg(value::uuid order by ordinality) into v_photo_ids
        from jsonb_array_elements_text(v_payload->'photoIds') with ordinality;
      if cardinality(v_photo_ids) not between 1 and 3 or
        (select count(*) from public.pet_photos where id=any(v_photo_ids)
          and pet_id=v_pet_id and user_id=p_user and not deleting) is distinct from cardinality(v_photo_ids)::bigint then
        raise exception 'NOT_FOUND';
      end if;
      if exists(select 1 from public.generations where user_id=p_user and status in ('queued','running','unknown')) then
        raise exception 'BUSY';
      end if;
      if v_user_count >= v_settings.user_daily_limit or v_global_count >= v_settings.global_daily_limit then
        raise exception 'QUOTA';
      end if;
      v_mode := case when p_data->>'provider' = 'mock' then 'mock' else 'real' end;
      v_reserved := 0;
      if v_mode = 'real' then
        select * into v_pricing from public.ai_pricing where provider=p_data->>'provider' and model=p_data->>'model'
          and effective_from<=now() order by effective_from desc, created_at desc limit 1;
        if not found or v_settings.daily_budget_usd is null or v_settings.daily_budget_usd <= 0 then
          raise exception 'PRICING';
        end if;
        v_reserved := (v_pricing.unit_config->>'maxRequestUsd')::numeric;
        if v_reserved <= 0 then raise exception 'PRICING'; end if;
        if public.last_walk_spent(v_day) + v_reserved > v_settings.daily_budget_usd then
          raise exception 'BUDGET';
        end if;
      end if;
      insert into public.generations(user_id,pet_id,style_id,parent_id,request_key,request_payload,request_hash,
        provider,model,prompt_version,prompt_text,options,status)
      values(p_user,v_pet_id,v_style_id,v_parent_id,(p_data->>'requestKey')::uuid,v_payload,v_hash,
        p_data->>'provider',p_data->>'model',v_style.version,p_data->>'prompt',v_payload->'options','queued')
      returning id into v_id;
      insert into public.generation_inputs(generation_id,photo_id,pet_id,user_id,position)
        select v_id,photo_id,v_pet_id,p_user,ordinality::int-1 from unnest(v_photo_ids) with ordinality t(photo_id,ordinality);
      update public.usage_global_daily set attempts=attempts+1 where day=v_day;
      update public.usage_daily set attempts=attempts+1 where day=v_day and user_id=p_user;
      insert into public.ai_usage_events(generation_id,user_id,day,mode,provider,model,pricing_version,reserved_usd,billing_state)
        values(v_id,p_user,v_day,v_mode,p_data->>'provider',p_data->>'model',
          case when v_mode='real' then v_pricing.version end,v_reserved,
          case when v_mode='real' then 'reserved' else 'not_charged' end);
      return jsonb_build_object('id',v_id,'status','queued');
    when 'claim' then
      select * into v_generation from public.generations where id=v_id and user_id=p_user and status='queued';
      if not found then
        select status into v_text from public.generations where id=v_id and user_id=p_user;
        if not found then raise exception 'NOT_FOUND'; end if;
        return jsonb_build_object('status',v_text,'claimed',false);
      end if;
      -- Re-validate right before execution: withdrawn consent fails the queued request without a provider call.
      if not public.last_walk_consent_active(p_user,p_data->>'policyVersion') then
        update public.generations set status='failed',error_code='CONSENT_WITHDRAWN',finished_at=now()
          where id=v_id and user_id=p_user and status='queued';
        update public.ai_usage_events set billing_state='not_charged' where generation_id=v_id;
        return jsonb_build_object('status','failed','claimed',false);
      end if;
      if not coalesce((select enabled from public.ai_settings where id=1),false) then
        raise exception 'PAUSED';
      end if;
      update public.generations set status='running',started_at=now(),lease_until=now()+interval '360 seconds'
        where id=v_id and user_id=p_user and status='queued' returning * into v_generation;
      if not found then
        return jsonb_build_object('status',(select status from public.generations where id=v_id),'claimed',false);
      end if;
      select reference_paths into v_style.reference_paths from public.styles where id=v_generation.style_id;
      select jsonb_agg(ph.storage_path order by i.position) into v_paths
        from public.generation_inputs i join public.pet_photos ph on ph.id=i.photo_id
        where i.generation_id=v_id and i.user_id=p_user;
      return jsonb_build_object('status','running','claimed',true,'petId',v_pet_id,
        'photos',v_paths,'references',v_style.reference_paths,'prompt',v_generation.prompt_text,
        'provider',v_generation.provider,'model',v_generation.model,'options',v_generation.options);
    when 'finalize' then
      update public.generations set status=p_data->>'status',output_path=p_data->>'path',
        provider_request_id=p_data->>'providerRequestId',error_code=p_data->>'errorCode',
        finished_at=now(),lease_until=null
      where id=v_id and user_id=p_user and status='running' returning * into v_generation;
      if not found then raise exception 'BUSY'; end if;
      select p.* into v_pricing from public.ai_usage_events e join public.ai_pricing p
        on p.provider=e.provider and p.model=e.model and p.version=e.pricing_version where e.generation_id=v_id;
      v_estimate := null;
      if found and p_data ? 'usage' and v_pricing.unit_config ? 'usdPerMillion' then
        v_estimate := (
          coalesce((p_data#>>'{usage,inputTextTokens}')::numeric,0) * (v_pricing.unit_config#>>'{usdPerMillion,textInput}')::numeric
          + coalesce((p_data#>>'{usage,inputImageTokens}')::numeric,0) * (v_pricing.unit_config#>>'{usdPerMillion,imageInput}')::numeric
          + coalesce((p_data#>>'{usage,outputTokens}')::numeric,0) * (v_pricing.unit_config#>>'{usdPerMillion,imageOutput}')::numeric
        ) / 1000000;
      end if;
      update public.ai_usage_events e set
        provider_request_id = coalesce(p_data->>'providerRequestId', e.provider_request_id),
        input_tokens = coalesce((p_data#>>'{usage,inputTokens}')::int, e.input_tokens),
        input_image_tokens = coalesce((p_data#>>'{usage,inputImageTokens}')::int, e.input_image_tokens),
        output_tokens = coalesce((p_data#>>'{usage,outputTokens}')::int, e.output_tokens),
        estimated_usd = coalesce(v_estimate, e.estimated_usd),
        over_reserve = coalesce(v_estimate > e.reserved_usd, false),
        billing_state = case when e.mode='mock' or not coalesce((p_data->>'sent')::boolean,true) then 'not_charged'
          when v_estimate is not null then 'estimated' else 'unknown' end
      where e.generation_id=v_id and e.billing_state in ('reserved','unknown');
      return jsonb_build_object('status',v_generation.status);
    when 'recover_one' then
      update public.generations set status=case when p_data->>'path' is not null then 'succeeded'
          when p_data->>'resolution'='failed' then 'failed' else 'unknown' end,
        output_path=p_data->>'path',error_code=case when p_data->>'path' is null then
          case when p_data->>'resolution'='failed' then 'OPERATOR_RESOLVED' else 'PROVIDER_UNKNOWN' end end,
        finished_at=now(),lease_until=null
      where id=v_id and user_id=p_user and (status='unknown' or (status='running' and lease_until<now()))
      returning status into v_text;
      if v_text is not null then
        update public.ai_usage_events set billing_state='unknown' where generation_id=v_id and billing_state='reserved';
      end if;
      return to_jsonb(v_text);
    when 'feedback' then
      perform 1 from public.generations where id=v_id and user_id=p_user and status='succeeded';
      if not found then raise exception 'NOT_FOUND'; end if;
      insert into public.generation_feedback(generation_id,user_id,pet_id,similarity,style_score,note)
        values(v_id,p_user,v_pet_id,(p_data->>'similarity')::int,(p_data->>'styleScore')::int,p_data->>'note')
        on conflict(generation_id) do update set similarity=excluded.similarity,
          style_score=excluded.style_score,note=excluded.note;
      return p_data - 'id';
    when 'generation_delete_begin' then
      update public.generations set status='deleting' where id=v_id and user_id=p_user
        and status not in ('running','unknown') returning id into v_id;
      if not found then raise exception 'BUSY'; end if;
      update public.pets set representative_generation_id=null where id=v_pet_id and representative_generation_id=v_id;
      return jsonb_build_object('outputs',jsonb_build_array(p_user::text||'/'||v_pet_id::text||'/'||v_id::text||'.png'));
    when 'generation_delete_finish' then
      if not exists(select 1 from public.generations where id=v_id and user_id=p_user and status='deleting') then
        return 'null';
      end if;
      update public.generations set parent_id=null where user_id=p_user and parent_id=v_id;
      delete from public.generations where id=v_id and user_id=p_user and status='deleting';
      return 'null';
    when 'photo_delete_begin' then
      select * into v_photo from public.pet_photos where id=v_id and user_id=p_user;
      if not found then raise exception 'NOT_FOUND'; end if;
      select array_agg(generation_id) into v_gen_ids from public.generation_inputs where photo_id=v_id and user_id=p_user;
      if v_gen_ids is not null and not coalesce((p_data->>'cascade')::boolean,false) then raise exception 'REFERENCED'; end if;
      if exists(select 1 from public.generations where id=any(v_gen_ids) and user_id=p_user
        and status in ('running','unknown')) then raise exception 'BUSY'; end if;
      update public.pets set representative_generation_id=null
        where id=v_pet_id and representative_generation_id=any(v_gen_ids);
      update public.pet_photos set deleting=true where id=v_id and user_id=p_user;
      update public.generations set status='deleting' where id=any(v_gen_ids) and user_id=p_user;
      return jsonb_build_object('originals',jsonb_build_array(v_photo.storage_path),
        'outputs',coalesce((select jsonb_agg(p_user::text||'/'||v_pet_id::text||'/'||g::text||'.png')
          from unnest(v_gen_ids) g),'[]'));
    when 'photo_delete_finish' then
      if not exists(select 1 from public.pet_photos where id=v_id and user_id=p_user and deleting) then return 'null'; end if;
      select array_agg(generation_id) into v_gen_ids from public.generation_inputs where photo_id=v_id and user_id=p_user;
      update public.generations set parent_id=null where user_id=p_user and parent_id=any(v_gen_ids);
      delete from public.generations where user_id=p_user and id=any(v_gen_ids) and status='deleting';
      delete from public.pet_photos where id=v_id and user_id=p_user and deleting;
      return 'null';
    when 'pet_delete_begin' then
      if exists(select 1 from public.generations where pet_id=v_pet_id and user_id=p_user
        and status in ('running','unknown')) then raise exception 'BUSY'; end if;
      update public.pets set deleting=true, representative_generation_id=null where id=v_pet_id and user_id=p_user;
      update public.generations set status='deleting' where pet_id=v_pet_id and user_id=p_user;
      update public.pet_photos set deleting=true where pet_id=v_pet_id and user_id=p_user;
      update public.memories set status='deleting' where pet_id=v_pet_id and user_id=p_user;
      update public.memory_media set state='deleting', position=null where pet_id=v_pet_id and user_id=p_user;
      return jsonb_build_object(
        'originals',coalesce((select jsonb_agg(storage_path) from public.pet_photos where pet_id=v_pet_id and user_id=p_user),'[]'),
        'outputs',coalesce((select jsonb_agg(p_user::text||'/'||pet_id::text||'/'||id::text||'.png')
          from public.generations where pet_id=v_pet_id and user_id=p_user),'[]'),
        'memoryMedia',coalesce((select jsonb_agg(storage_path) from public.memory_media where pet_id=v_pet_id and user_id=p_user),'[]'),
        'memoryThumbnails',coalesce((select jsonb_agg(thumbnail_path) from public.memory_media
          where pet_id=v_pet_id and user_id=p_user and thumbnail_path is not null),'[]'));
    when 'pet_delete_finish' then
      if not v_pet.deleting then return 'null'; end if;
      update public.generations set parent_id=null where pet_id=v_pet_id and user_id=p_user and parent_id is not null;
      delete from public.generations where pet_id=v_pet_id and user_id=p_user;
      delete from public.pet_photos where pet_id=v_pet_id and user_id=p_user;
      delete from public.memory_media where pet_id=v_pet_id and user_id=p_user;
      delete from public.memories where pet_id=v_pet_id and user_id=p_user;
      delete from public.letters where pet_id=v_pet_id and user_id=p_user;
      delete from public.pets where id=v_pet_id and user_id=p_user;
      return 'null';
    else raise exception 'INVALID';
  end case;
end;
$$;

-- 11. Memories and letters RPC ----------------------------------------------------------------
create function public.last_walk_memory_json(p_id uuid, p_user uuid, p_staged boolean) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id',m.id,'petId',m.pet_id,'petName',p.name,'title',m.title,'body',m.body,
    'eventDate',m.event_date,'version',m.version,'status',m.status,'createdAt',m.created_at,'updatedAt',m.updated_at,
    'media',coalesce((select jsonb_agg(jsonb_build_object('id',mm.id,'position',mm.position,'state',mm.state,
        'width',mm.width,'height',mm.height,'path',mm.storage_path,'thumbPath',mm.thumbnail_path)
        order by mm.position nulls last, mm.created_at, mm.id)
      from public.memory_media mm where mm.memory_id=m.id and mm.user_id=p_user
        and (mm.state='ready' or (p_staged and mm.state='staged'))),'[]'))
  from public.memories m join public.pets p on p.id=m.pet_id
  where m.id=p_id and m.user_id=p_user and m.status<>'deleting' and not p.deleting
$$;

create function public.last_walk_memory(p_action text, p_user uuid, p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p_data->>'id')::uuid;
  v_pet_id uuid := (p_data->>'petId')::uuid;
  v_media_id uuid := (p_data->>'mediaId')::uuid;
  v_memory public.memories%rowtype;
  v_letter public.letters%rowtype;
  v_ids uuid[];
  v_paths jsonb;
  v_result jsonb;
  v_cursor_date date := (p_data->>'cursorDate')::date;
  v_cursor_id uuid := (p_data->>'cursorId')::uuid;
  v_cursor_null boolean := coalesce((p_data->>'cursorNull')::boolean,false);
  v_year text := p_data->>'year';
  v_limit integer := least(greatest(coalesce((p_data->>'limit')::int,20),1),50);
begin
  if p_user is null then raise exception 'UNAUTHENTICATED'; end if;

  if p_action in ('memories','letters','memory','memory_file','letter') then
    perform public.last_walk_active(p_user);
    if v_pet_id is not null and not exists(select 1 from public.pets where id=v_pet_id and user_id=p_user and not deleting) then
      raise exception 'NOT_FOUND';
    end if;
  end if;

  case p_action
    when 'memories' then
      -- Timeline order: event_date desc nulls last, id desc. The cursor carries whether it is in the undated section.
      return coalesce((select jsonb_agg(public.last_walk_memory_json(r.id,p_user,false)
          order by r.event_date desc nulls last, r.id desc) from (
        select m.id, m.event_date from public.memories m join public.pets p on p.id=m.pet_id
        where m.user_id=p_user and m.status='ready' and not p.deleting
          and (v_pet_id is null or m.pet_id=v_pet_id)
          and (v_year is null or (v_year='undated' and m.event_date is null)
            or (v_year ~ '^[0-9]{4}$' and extract(year from m.event_date)=v_year::int))
          and (v_cursor_id is null
            or (v_cursor_null and m.event_date is null and m.id < v_cursor_id)
            or (not v_cursor_null and (m.event_date < v_cursor_date or (m.event_date = v_cursor_date and m.id < v_cursor_id)
              or m.event_date is null)))
        order by m.event_date desc nulls last, m.id desc limit v_limit + 1) r),'[]');
    when 'memory_years' then
      perform public.last_walk_active(p_user);
      return coalesce((select jsonb_agg(y order by y desc nulls last) from (
        select distinct extract(year from event_date)::int y from public.memories m join public.pets p on p.id=m.pet_id
        where m.user_id=p_user and m.status='ready' and not p.deleting and (v_pet_id is null or m.pet_id=v_pet_id)) t),'[]');
    when 'memory' then
      v_result := public.last_walk_memory_json(v_id,p_user,coalesce((p_data->>'staged')::boolean,false));
      if v_result is null then raise exception 'NOT_FOUND'; end if;
      return v_result;
    when 'memory_file' then
      select to_jsonb(case when coalesce((p_data->>'thumb')::boolean,false) then coalesce(mm.thumbnail_path,mm.storage_path)
          else mm.storage_path end) into v_result
        from public.memory_media mm join public.memories m on m.id=mm.memory_id join public.pets p on p.id=mm.pet_id
        where mm.id=v_media_id and mm.user_id=p_user and mm.state in ('ready','staged')
          and m.status<>'deleting' and not p.deleting;
      if v_result is null then raise exception 'NOT_FOUND'; end if;
      return v_result;
    when 'letters' then
      return coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'petId',l.pet_id,'petName',p.name,'title',l.title,
          'body',l.body,'writtenOn',l.written_on,'version',l.version,'createdAt',l.created_at,'updatedAt',l.updated_at)
          order by l.written_on desc, l.id desc)
        from (select * from public.letters where user_id=p_user and (v_pet_id is null or pet_id=v_pet_id)
          and (v_cursor_id is null or (written_on,id) < (v_cursor_date,v_cursor_id))
          order by written_on desc, id desc limit v_limit + 1) l
        join public.pets p on p.id=l.pet_id where not p.deleting),'[]');
    when 'letter' then
      select jsonb_build_object('id',l.id,'petId',l.pet_id,'petName',p.name,'title',l.title,'body',l.body,
        'writtenOn',l.written_on,'version',l.version,'createdAt',l.created_at,'updatedAt',l.updated_at) into v_result
        from public.letters l join public.pets p on p.id=l.pet_id
        where l.id=v_id and l.user_id=p_user and not p.deleting;
      if v_result is null then raise exception 'NOT_FOUND'; end if;
      return v_result;
    else null;
  end case;

  -- Mutations: profile -> pet -> memory/letter row.
  perform public.last_walk_active(p_user, case when p_action='media_add' then 'update' else 'share' end);
  if p_action in ('memory_create','letter_create') then
    null;
  elsif p_action in ('letter_update','letter_delete') then
    select pet_id into v_pet_id from public.letters where id=v_id and user_id=p_user;
  else
    select pet_id into v_pet_id from public.memories where id=v_id and user_id=p_user;
  end if;
  perform 1 from public.pets where id=v_pet_id and user_id=p_user and (not deleting or p_action in ('memory_delete_finish','media_purge'))
    for update;
  if not found then
    if p_action in ('memory_delete_finish','media_purge') then return 'null'; end if;
    raise exception 'NOT_FOUND';
  end if;

  case p_action
    when 'memory_create' then
      insert into public.memories(user_id,pet_id,title,body,event_date)
        values(p_user,v_pet_id,btrim(p_data->>'title'),coalesce(p_data->>'body',''),(p_data->>'eventDate')::date)
        returning id into v_id;
      return public.last_walk_memory_json(v_id,p_user,true);
    when 'letter_create' then
      insert into public.letters(user_id,pet_id,title,body,written_on)
        values(p_user,v_pet_id,btrim(p_data->>'title'),p_data->>'body',(p_data->>'writtenOn')::date) returning id into v_id;
      return public.last_walk_memory('letter',p_user,jsonb_build_object('id',v_id));
    when 'letter_update' then
      select * into v_letter from public.letters where id=v_id and user_id=p_user for update;
      if v_letter.version <> (p_data->>'version')::int then raise exception 'VERSION_CONFLICT'; end if;
      update public.letters set
        title=case when p_data ? 'title' then btrim(p_data->>'title') else title end,
        body=case when p_data ? 'body' then p_data->>'body' else body end,
        written_on=case when p_data ? 'writtenOn' then (p_data->>'writtenOn')::date else written_on end,
        version=version+1 where id=v_id and user_id=p_user;
      return public.last_walk_memory('letter',p_user,jsonb_build_object('id',v_id));
    when 'letter_delete' then
      delete from public.letters where id=v_id and user_id=p_user;
      return 'null';
    else null;
  end case;

  select * into v_memory from public.memories where id=v_id and user_id=p_user for update;
  if v_memory.status='deleting' and p_action not in ('memory_delete_begin','memory_delete_finish','media_purge') then
    raise exception 'BUSY';
  end if;

  case p_action
    when 'media_add' then
      if (select count(*) from public.memory_media where memory_id=v_id and state<>'deleting') >= 10 then
        raise exception 'PHOTO_LIMIT';
      end if;
      if public.last_walk_storage_used(p_user) + (p_data->>'size')::bigint + (p_data->>'thumbSize')::bigint
          > (p_data->>'storageLimit')::bigint then
        raise exception 'STORAGE_LIMIT';
      end if;
      insert into public.memory_media(id,memory_id,pet_id,user_id,storage_path,thumbnail_path,mime_type,byte_size,
          thumbnail_size,width,height,state)
        values(v_media_id,v_id,v_memory.pet_id,p_user,p_data->>'path',p_data->>'thumbPath','image/webp',
          (p_data->>'size')::bigint,(p_data->>'thumbSize')::bigint,(p_data->>'width')::int,(p_data->>'height')::int,'staged');
      return jsonb_build_object('id',v_media_id,'width',(p_data->>'width')::int,'height',(p_data->>'height')::int,
        'path',p_data->>'path','thumbPath',p_data->>'thumbPath','state','staged');
    when 'media_remove_staged' then
      update public.memory_media set state='deleting' where id=v_media_id and memory_id=v_id and user_id=p_user
        and state in ('staged','deleting') returning jsonb_build_object('media',jsonb_build_array(storage_path),
          'thumbnails',jsonb_build_array(thumbnail_path)) into v_paths;
      if v_paths is null then
        if exists(select 1 from public.memory_media where id=v_media_id and memory_id=v_id and state='ready') then
          raise exception 'REFERENCED';
        end if;
        raise exception 'NOT_FOUND';
      end if;
      return v_paths;
    when 'finalize' then
      -- One transaction swaps the visible media list; the previous ready record stays intact on any failure.
      if v_memory.version <> (p_data->>'version')::int then raise exception 'VERSION_CONFLICT'; end if;
      if p_data ? 'mediaIds' then
        select coalesce(array_agg(value::uuid order by ordinality),'{}') into v_ids
          from jsonb_array_elements_text(p_data->'mediaIds') with ordinality;
      else
        select coalesce(array_agg(id order by position),'{}') into v_ids from public.memory_media
          where memory_id=v_id and state='ready';
      end if;
      if cardinality(v_ids) > 5 or cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) x) then
        raise exception 'INVALID';
      end if;
      if (select count(*) from public.memory_media where id=any(v_ids) and memory_id=v_id and user_id=p_user
          and state in ('staged','ready')) <> cardinality(v_ids) then
        raise exception 'NOT_FOUND';
      end if;
      if cardinality(v_ids)=0 and btrim(case when p_data ? 'body' then p_data->>'body' else v_memory.body end)='' then
        raise exception 'MEMORY_EMPTY';
      end if;
      select jsonb_build_object('media',coalesce(jsonb_agg(storage_path),'[]'),
          'thumbnails',coalesce(jsonb_agg(thumbnail_path) filter (where thumbnail_path is not null),'[]'))
        into v_paths from public.memory_media where memory_id=v_id and state<>'deleting' and not (id=any(v_ids));
      update public.memory_media set state='deleting', position=null
        where memory_id=v_id and state<>'deleting' and not (id=any(v_ids));
      update public.memory_media mm set state='ready', position=t.ordinality-1
        from unnest(v_ids) with ordinality t(media_id,ordinality) where mm.id=t.media_id and mm.memory_id=v_id;
      update public.memories set
        title=case when p_data ? 'title' then btrim(p_data->>'title') else title end,
        body=case when p_data ? 'body' then p_data->>'body' else body end,
        event_date=case when p_data ? 'eventDate' then (p_data->>'eventDate')::date else event_date end,
        status='ready', version=version+1 where id=v_id and user_id=p_user;
      return jsonb_build_object('memory',public.last_walk_memory_json(v_id,p_user,false),'removed',v_paths);
    when 'media_purge' then
      delete from public.memory_media where memory_id=v_id and user_id=p_user and state='deleting'
        and (not p_data ? 'mediaIds' or id in (select value::uuid from jsonb_array_elements_text(p_data->'mediaIds')));
      return 'null';
    when 'memory_delete_begin' then
      update public.memories set status='deleting' where id=v_id and user_id=p_user;
      update public.memory_media set state='deleting', position=null where memory_id=v_id and user_id=p_user;
      return jsonb_build_object(
        'media',coalesce((select jsonb_agg(storage_path) from public.memory_media where memory_id=v_id),'[]'),
        'thumbnails',coalesce((select jsonb_agg(thumbnail_path) from public.memory_media
          where memory_id=v_id and thumbnail_path is not null),'[]'));
    when 'memory_delete_finish' then
      if v_memory.id is null or v_memory.status<>'deleting' then return 'null'; end if;
      delete from public.memory_media where memory_id=v_id and user_id=p_user;
      delete from public.memories where id=v_id and user_id=p_user;
      return 'null';
    else raise exception 'INVALID';
  end case;
end;
$$;

-- 12. Admin RPC ---------------------------------------------------------------------------------
create function public.last_walk_admin_role(p_user uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select a.role from public.admin_roles a join public.profiles p on p.user_id=a.user_id
  where a.user_id=p_user and a.enabled and p.account_status='active'
$$;

create function public.last_walk_admin(p_action text, p_user uuid, p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_role text;
  v_id uuid := (p_data->>'id')::uuid;
  v_from date := coalesce((p_data->>'from')::date, (now() at time zone 'UTC')::date - 6);
  v_to date := coalesce((p_data->>'to')::date, (now() at time zone 'UTC')::date);
  v_day date := (now() at time zone 'UTC')::date;
  v_model text := nullif(p_data->>'model','');
  v_mode text := nullif(p_data->>'mode','');
  v_settings public.ai_settings%rowtype;
  v_before jsonb;
  v_generation public.generations%rowtype;
  v_result jsonb;
begin
  -- CLI-only operations run without an authenticated actor.
  if p_action = 'grant' then
    insert into public.admin_roles(user_id,role,enabled) values((p_data->>'userId')::uuid,p_data->>'role',
      coalesce((p_data->>'enabled')::boolean,true))
      on conflict(user_id) do update set role=excluded.role, enabled=excluded.enabled;
    insert into public.admin_audit_logs(actor_id,action,target_type,target_id,sanitized_details)
      values(null,'admin_role_set','user',p_data->>'userId',jsonb_build_object('role',p_data->>'role',
        'enabled',coalesce((p_data->>'enabled')::boolean,true),'source','cli'));
    return jsonb_build_object('userId',p_data->>'userId','role',p_data->>'role');
  elsif p_action = 'settings_seed' then
    select * into v_settings from public.ai_settings where id=1 for update;
    if v_settings.version <> 1 or v_settings.updated_by is not null then return to_jsonb(false); end if;
    update public.ai_settings set user_daily_limit=(p_data->>'userLimit')::int,
      global_daily_limit=(p_data->>'globalLimit')::int,
      daily_budget_usd=nullif(p_data->>'budgetUsd','')::numeric where id=1
      and (user_daily_limit,global_daily_limit,daily_budget_usd) is distinct from
        ((p_data->>'userLimit')::int,(p_data->>'globalLimit')::int,nullif(p_data->>'budgetUsd','')::numeric);
    return to_jsonb(found);
  elsif p_action = 'pricing_add' then
    insert into public.ai_pricing(provider,model,version,unit_config,source_url,checked_on,effective_from)
      values(p_data->>'provider',p_data->>'model',p_data->>'version',p_data->'unitConfig',p_data->>'sourceUrl',
        (p_data->>'checkedOn')::date,(p_data->>'effectiveFrom')::timestamptz) on conflict do nothing;
    if found then
      insert into public.admin_audit_logs(actor_id,action,target_type,target_id,sanitized_details)
        values(null,'pricing_add','pricing',p_data->>'model',jsonb_build_object('version',p_data->>'version',
          'sourceUrl',p_data->>'sourceUrl','checkedOn',p_data->>'checkedOn','source','cli'));
    end if;
    return to_jsonb(found);
  end if;

  v_role := public.last_walk_admin_role(p_user);
  if v_role is null then raise exception 'FORBIDDEN'; end if;

  case p_action
    when 'role' then
      return jsonb_build_object('role',v_role);
    when 'overview' then
      if v_to < v_from or v_to - v_from > 366 then raise exception 'INVALID'; end if;
      select * into v_settings from public.ai_settings where id=1;
      with g as (
        select * from public.generations where created_at >= v_from::timestamp at time zone 'UTC'
          and created_at < (v_to + 1)::timestamp at time zone 'UTC'
          and (v_model is null or model=v_model) and (v_mode is null or mode=v_mode)
      ), e as (
        select * from public.ai_usage_events where day between v_from and v_to and mode='real'
          and (v_model is null or model=v_model) and (v_mode is null or v_mode='real')
      )
      select jsonb_build_object(
        'from',v_from,'to',v_to,
        'signups',(select count(*) from public.profiles where created_at >= v_from::timestamp at time zone 'UTC'
          and created_at < (v_to + 1)::timestamp at time zone 'UTC'),
        'activeUsers',(select count(distinct user_id) from (
          select user_id from public.generations where created_at >= v_from::timestamp at time zone 'UTC'
            and created_at < (v_to + 1)::timestamp at time zone 'UTC'
          union all select user_id from public.memories where created_at >= v_from::timestamp at time zone 'UTC'
            and created_at < (v_to + 1)::timestamp at time zone 'UTC'
          union all select user_id from public.letters where created_at >= v_from::timestamp at time zone 'UTC'
            and created_at < (v_to + 1)::timestamp at time zone 'UTC') a),
        'requests',(select count(*) from g),
        'succeeded',(select count(*) from g where status='succeeded'),
        'failed',(select count(*) from g where status='failed'),
        'unknown',(select count(*) from g where status='unknown'),
        'pending',(select count(*) from g where status in ('queued','running')),
        'mockRequests',(select count(*) from g where mode='mock'),
        'realCalls',(select count(*) from g where mode='real' and started_at is not null),
        'failureRate',(select case when count(*) filter (where status in ('succeeded','failed'))=0 then null
          else round(count(*) filter (where status='failed')::numeric /
            count(*) filter (where status in ('succeeded','failed')), 4) end from g),
        'avgSeconds',(select round(avg(extract(epoch from finished_at-started_at))::numeric,1) from g
          where status='succeeded' and started_at is not null and finished_at is not null),
        'cost',jsonb_build_object(
          'confirmedUsd',(select coalesce(sum(actual_usd),0) from e where billing_state='confirmed'),
          'estimatedUsd',(select coalesce(sum(estimated_usd),0) from e where billing_state='estimated'),
          'reservedOrUnknownUsd',(select coalesce(sum(reserved_usd),0) from e
            where billing_state in ('reserved','unknown') and pricing_version is not null),
          'unpricedCount',(select count(*) from e where billing_state in ('reserved','unknown') and pricing_version is null),
          'confirmedCount',(select count(*) from e where billing_state='confirmed'),
          'estimatedCount',(select count(*) from e where billing_state='estimated'),
          'reservedOrUnknownCount',(select count(*) from e where billing_state in ('reserved','unknown')),
          'notChargedCount',(select count(*) from e where billing_state='not_charged')),
        'byModel',coalesce((select jsonb_agg(m order by m->>'model') from (
          select jsonb_build_object('model',model,'mode',mode,'requests',count(*),
            'succeeded',count(*) filter (where status='succeeded'),'failed',count(*) filter (where status='failed'),
            'unknown',count(*) filter (where status='unknown')) m from g group by model, mode) t),'[]'),
        'today',jsonb_build_object('day',v_day,
          'globalAttempts',coalesce((select attempts from public.usage_global_daily where day=v_day),0),
          'globalLimit',v_settings.global_daily_limit,'userLimit',v_settings.user_daily_limit,
          'remainingRequests',greatest(v_settings.global_daily_limit -
            coalesce((select attempts from public.usage_global_daily where day=v_day),0),0),
          'budgetUsd',v_settings.daily_budget_usd,'spentUsd',public.last_walk_spent(v_day),
          'remainingBudgetUsd',case when v_settings.daily_budget_usd is null then null
            else greatest(v_settings.daily_budget_usd - public.last_walk_spent(v_day),0) end,
          'enabled',v_settings.enabled,
          'overrunPending',(select count(*) from public.ai_usage_events where over_reserve and not over_reserve_acknowledged))
      ) into v_result;
      return v_result;
    when 'generations' then
      return coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'createdAt',g.created_at,'status',g.status,
          'mode',g.mode,'provider',g.provider,'model',g.model,'errorCode',g.error_code,
          'providerRequestId',g.provider_request_id,'startedAt',g.started_at,'finishedAt',g.finished_at,
          'leaseExpired',g.status='running' and g.lease_until<now(),
          'cost',(select jsonb_build_object('billingState',e.billing_state,'pricingVersion',e.pricing_version,
            'reservedUsd',e.reserved_usd,'estimatedUsd',e.estimated_usd,'actualUsd',e.actual_usd,
            'overReserve',e.over_reserve and not e.over_reserve_acknowledged)
            from public.ai_usage_events e where e.generation_id=g.id))
          order by g.created_at desc, g.id desc)
        from (select * from public.generations
          where (p_data->>'status' is null or status=p_data->>'status')
            and created_at >= v_from::timestamp at time zone 'UTC' and created_at < (v_to + 1)::timestamp at time zone 'UTC'
            and (p_data->>'cursor' is null or (created_at,id) < ((p_data->>'cursor')::timestamptz,(p_data->>'beforeId')::uuid))
          order by created_at desc, id desc limit 21) g),'[]');
    when 'settings' then
      return (select jsonb_build_object('userDailyLimit',user_daily_limit,'globalDailyLimit',global_daily_limit,
        'dailyBudgetUsd',daily_budget_usd,'enabled',enabled,'version',version,'updatedAt',updated_at,'role',v_role,
        'pricing',coalesce((select jsonb_agg(jsonb_build_object('provider',provider,'model',model,'version',version,
          'maxRequestUsd',unit_config->>'maxRequestUsd','sourceUrl',source_url,'checkedOn',checked_on,
          'effectiveFrom',effective_from) order by effective_from desc) from public.ai_pricing),'[]'),
        'audit',coalesce((select jsonb_agg(jsonb_build_object('id',id,'action',action,'targetType',target_type,
          'targetId',target_id,'details',sanitized_details,'createdAt',created_at) order by created_at desc)
          from (select * from public.admin_audit_logs order by created_at desc limit 20) l),'[]'))
        from public.ai_settings where id=1);
    when 'settings_update' then
      if v_role <> 'owner' then raise exception 'FORBIDDEN'; end if;
      select * into v_settings from public.ai_settings where id=1 for update;
      if v_settings.version <> (p_data->>'version')::int then raise exception 'VERSION_CONFLICT'; end if;
      v_before := jsonb_build_object('userDailyLimit',v_settings.user_daily_limit,'globalDailyLimit',v_settings.global_daily_limit,
        'dailyBudgetUsd',v_settings.daily_budget_usd,'enabled',v_settings.enabled);
      update public.ai_settings set
        user_daily_limit=coalesce((p_data->>'userDailyLimit')::int,user_daily_limit),
        global_daily_limit=coalesce((p_data->>'globalDailyLimit')::int,global_daily_limit),
        daily_budget_usd=case when p_data ? 'dailyBudgetUsd' then (p_data->>'dailyBudgetUsd')::numeric else daily_budget_usd end,
        enabled=coalesce((p_data->>'enabled')::boolean,enabled),
        version=version+1, updated_by=p_user where id=1 returning * into v_settings;
      insert into public.admin_audit_logs(actor_id,action,target_type,target_id,sanitized_details)
        values(p_user,'settings_update','ai_settings','1',jsonb_build_object('before',v_before,
          'after',jsonb_build_object('userDailyLimit',v_settings.user_daily_limit,'globalDailyLimit',v_settings.global_daily_limit,
            'dailyBudgetUsd',v_settings.daily_budget_usd,'enabled',v_settings.enabled),
          'version',v_settings.version,'reason',left(coalesce(p_data->>'reason',''),200)));
      return public.last_walk_admin('settings',p_user,'{}');
    when 'reconcile_target' then
      select * into v_generation from public.generations where id=v_id;
      if not found then raise exception 'NOT_FOUND'; end if;
      return jsonb_build_object('id',v_generation.id,'userId',v_generation.user_id,'petId',v_generation.pet_id,
        'status',v_generation.status,'leaseExpired',v_generation.status='running' and v_generation.lease_until<now());
    when 'reconcile' then
      -- Never calls the provider. Every action requires a reason and is audited.
      if char_length(btrim(coalesce(p_data->>'reason',''))) not between 2 and 200 then raise exception 'INVALID'; end if;
      select * into v_generation from public.generations where id=v_id;
      if not found then raise exception 'NOT_FOUND'; end if;
      perform 1 from public.pets where id=v_generation.pet_id for update;
      select * into v_generation from public.generations where id=v_id for update;
      case p_data->>'action'
        when 'resolve_failed' then
          if not (v_generation.status='unknown' or (v_generation.status='running' and v_generation.lease_until<now())) then
            raise exception 'BUSY';
          end if;
          update public.generations set status='failed',error_code='OPERATOR_RESOLVED',finished_at=now(),lease_until=null
            where id=v_id;
          update public.ai_usage_events set billing_state='unknown' where generation_id=v_id and billing_state='reserved';
        when 'recover_succeeded' then
          if not (v_generation.status='unknown' or (v_generation.status='running' and v_generation.lease_until<now())) then
            raise exception 'BUSY';
          end if;
          update public.generations set status='succeeded',error_code=null,finished_at=now(),lease_until=null,
            output_path=v_generation.user_id::text||'/'||v_generation.pet_id::text||'/'||v_generation.id::text||'.png'
            where id=v_id;
          update public.ai_usage_events set billing_state='unknown' where generation_id=v_id and billing_state='reserved';
        when 'confirm_cost' then
          if (p_data->>'actualUsd') !~ '^[0-9]+(\.[0-9]{1,6})?$' then raise exception 'INVALID'; end if;
          update public.ai_usage_events set actual_usd=(p_data->>'actualUsd')::numeric, billing_state='confirmed',
            over_reserve=over_reserve or (p_data->>'actualUsd')::numeric > reserved_usd
            where generation_id=v_id and mode='real';
          if not found then raise exception 'NOT_FOUND'; end if;
        when 'mark_not_charged' then
          update public.ai_usage_events set billing_state='not_charged', actual_usd=null
            where generation_id=v_id and mode='real';
          if not found then raise exception 'NOT_FOUND'; end if;
        when 'acknowledge_overrun' then
          update public.ai_usage_events set over_reserve_acknowledged=true where generation_id=v_id and over_reserve;
          if not found then raise exception 'NOT_FOUND'; end if;
        else raise exception 'INVALID';
      end case;
      insert into public.admin_audit_logs(actor_id,action,target_type,target_id,sanitized_details)
        values(p_user,'generation_'||(p_data->>'action'),'generation',v_id::text,jsonb_build_object(
          'previousStatus',v_generation.status,'reason',left(btrim(p_data->>'reason'),200),
          'actualUsd',p_data->>'actualUsd'));
      return (select jsonb_build_object('id',id,'status',status,'errorCode',error_code) from public.generations where id=v_id);
    else raise exception 'INVALID';
  end case;
end;
$$;

-- 13. Privacy RPC -------------------------------------------------------------------------------
create function public.last_walk_privacy(p_action text, p_user uuid, p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p_data->>'id')::uuid;
  v_job public.deletion_jobs%rowtype;
  v_hits integer;
  v_result jsonb;
begin
  case p_action
    when 'rate_hit' then
      insert into public.rate_limits(key,window_start,hits) values(p_data->>'key',now(),1)
        on conflict(key) do update set
          hits=case when public.rate_limits.window_start < now() - make_interval(secs => (p_data->>'windowSeconds')::int)
            then 1 else public.rate_limits.hits+1 end,
          window_start=case when public.rate_limits.window_start < now() - make_interval(secs => (p_data->>'windowSeconds')::int)
            then now() else public.rate_limits.window_start end
        returning hits into v_hits;
      if v_hits > (p_data->>'limit')::int then raise exception 'RATE_LIMIT'; end if;
      return to_jsonb(v_hits);
    when 'deletion_status' then
      select * into v_job from public.deletion_jobs where receipt_hash=p_data->>'receiptHash' and receipt_expires_at>now();
      if not found then raise exception 'NOT_FOUND'; end if;
      return jsonb_build_object('status',v_job.status,'phase',v_job.phase,'updatedAt',v_job.updated_at,
        'retryable',v_job.status in ('failed','queued') or (v_job.status='running' and v_job.lease_until<now()));
    when 'deletion_job_by_receipt' then
      select * into v_job from public.deletion_jobs where receipt_hash=p_data->>'receiptHash' and receipt_expires_at>now();
      if not found then raise exception 'NOT_FOUND'; end if;
      return jsonb_build_object('id',v_job.id);
    when 'deletion_jobs_pending' then
      return coalesce((select jsonb_agg(id order by created_at) from public.deletion_jobs
        where status in ('queued','failed') or (status='running' and lease_until<now())),'[]');
    when 'export_expired' then
      return coalesce((select jsonb_agg(jsonb_build_object('id',id,'path',output_path)) from public.export_jobs
        where expires_at<now() or status='failed'),'[]');
    when 'export_purge' then
      delete from public.export_jobs where id=v_id and (expires_at<now() or status='failed');
      return 'null';
    when 'stale_media' then
      -- Released media, uploads never finalized within 24 hours, and media of interrupted memory deletions.
      return coalesce((select jsonb_agg(jsonb_build_object('id',mm.id,'memoryId',mm.memory_id,'path',mm.storage_path,
          'thumbPath',mm.thumbnail_path))
        from (select mm.* from public.memory_media mm join public.memories m on m.id=mm.memory_id
          where mm.state='deleting' or m.status='deleting'
            or (mm.state='staged' and mm.created_at < now() - interval '24 hours')
          order by mm.created_at limit 500) mm),'[]');
    when 'stale_media_purge' then
      delete from public.memory_media mm using public.memories m
        where m.id=mm.memory_id and mm.id in (select value::uuid from jsonb_array_elements_text(p_data->'ids'))
          and (mm.state<>'ready' or m.status='deleting');
      -- Drafts abandoned for a day and memories whose deletion was interrupted, once no media rows remain.
      delete from public.memories m where (m.status='deleting' or (m.status='draft' and m.created_at < now() - interval '24 hours'))
        and not exists(select 1 from public.memory_media mm where mm.memory_id=m.id);
      return 'null';
    when 'job_claim' then
      update public.deletion_jobs set status='running', attempts=attempts+1, lease_until=now()+interval '240 seconds',
        error_code=null
        where id=v_id and (status in ('queued','failed') or (status='running' and lease_until<now()))
        returning * into v_job;
      if not found then
        select * into v_job from public.deletion_jobs where id=v_id;
        if not found then raise exception 'NOT_FOUND'; end if;
        return jsonb_build_object('claimed',false,'status',v_job.status,'phase',v_job.phase);
      end if;
      return jsonb_build_object('claimed',true,'status',v_job.status,'phase',v_job.phase,'userId',v_job.user_id);
    when 'job_phase' then
      update public.deletion_jobs set phase=p_data->>'phase' where id=v_id and status='running';
      return 'null';
    when 'job_fail' then
      update public.deletion_jobs set status='failed', error_code=left(p_data->>'errorCode',80), lease_until=null
        where id=v_id and status='running';
      return 'null';
    when 'job_manifest' then
      return coalesce((select jsonb_agg(jsonb_build_object('bucket',bucket,'path',path))
        from public.deletion_manifest where job_id=v_id and not removed),'[]');
    when 'job_manifest_removed' then
      update public.deletion_manifest set removed=true where job_id=v_id and bucket=p_data->>'bucket'
        and path in (select value from jsonb_array_elements_text(p_data->'paths'));
      return 'null';
    when 'job_running_generations' then
      select user_id into v_job.user_id from public.deletion_jobs where id=v_id;
      -- Expired leases are no longer in flight: mark them unknown so the job can continue.
      update public.generations set status='unknown',error_code='PROVIDER_UNKNOWN',lease_until=null,finished_at=now()
        where user_id=v_job.user_id and status='running' and lease_until<now();
      return to_jsonb((select count(*) from public.generations where user_id=v_job.user_id and status='running'));
    when 'job_delete_rows' then
      select * into v_job from public.deletion_jobs where id=v_id and status='running' and scope='account';
      if not found then raise exception 'BUSY'; end if;
      if v_job.user_id is null then return 'null'; end if;
      perform 1 from public.profiles where user_id=v_job.user_id for update;
      update public.pets set representative_generation_id=null where user_id=v_job.user_id;
      update public.generations set parent_id=null where user_id=v_job.user_id and parent_id is not null;
      -- Keep only non-identifying cost aggregates.
      update public.ai_usage_events set user_id=null, provider_request_id=null where user_id=v_job.user_id;
      delete from public.generation_feedback where user_id=v_job.user_id;
      delete from public.generation_inputs where user_id=v_job.user_id;
      delete from public.generations where user_id=v_job.user_id;
      delete from public.pet_photos where user_id=v_job.user_id;
      delete from public.memory_media where user_id=v_job.user_id;
      delete from public.memories where user_id=v_job.user_id;
      delete from public.letters where user_id=v_job.user_id;
      delete from public.pets where user_id=v_job.user_id;
      delete from public.consents where user_id=v_job.user_id;
      delete from public.usage_daily where user_id=v_job.user_id;
      delete from public.export_jobs where user_id=v_job.user_id;
      delete from public.admin_roles where user_id=v_job.user_id;
      delete from public.profiles where user_id=v_job.user_id;
      update public.deletion_jobs set phase='auth' where id=v_id;
      return 'null';
    when 'job_finish' then
      delete from public.deletion_manifest where job_id=v_id;
      update public.deletion_jobs set status='succeeded', phase='done', lease_until=null, user_id=null, error_code=null
        where id=v_id and status='running';
      return 'null';
    else null;
  end case;

  if p_user is null then raise exception 'UNAUTHENTICATED'; end if;

  case p_action
    when 'account_delete_begin' then
      perform public.last_walk_active(p_user,'update');
      update public.profiles set account_status='deleting' where user_id=p_user;
      -- Queued work never reaches the provider once the account is closing.
      update public.ai_usage_events set billing_state='not_charged'
        where generation_id in (select id from public.generations where user_id=p_user and status='queued');
      update public.generations set status='failed', error_code='ACCOUNT_DELETED', finished_at=now()
        where user_id=p_user and status='queued';
      insert into public.deletion_jobs(user_id,scope,target_id,status,phase,receipt_hash,receipt_expires_at)
        values(p_user,'account',null,'queued','queued',p_data->>'receiptHash',now()+interval '7 days')
        returning * into v_job;
      insert into public.deletion_manifest(job_id,bucket,path)
        select v_job.id,'pet-originals',storage_path from public.pet_photos where user_id=p_user
        union select v_job.id,'pet-generations',user_id::text||'/'||pet_id::text||'/'||id::text||'.png'
          from public.generations where user_id=p_user
        union select v_job.id,'memory-media',storage_path from public.memory_media where user_id=p_user
        union select v_job.id,'memory-thumbnails',thumbnail_path from public.memory_media
          where user_id=p_user and thumbnail_path is not null
        union select v_job.id,'user-exports',output_path from public.export_jobs where user_id=p_user and output_path is not null;
      return jsonb_build_object('id',v_job.id,'status',v_job.status);
    when 'deletion_job' then
      select jsonb_build_object('id',id,'scope',scope,'status',status,'phase',phase,'attempts',attempts,
        'errorCode',error_code,'updatedAt',updated_at) into v_result
        from public.deletion_jobs where id=v_id and user_id=p_user;
      if v_result is null then raise exception 'NOT_FOUND'; end if;
      return v_result;
    when 'export_begin' then
      perform public.last_walk_active(p_user,'update');
      if exists(select 1 from public.export_jobs where user_id=p_user and created_at > now() - interval '1 minute') then
        raise exception 'RATE_LIMIT';
      end if;
      insert into public.export_jobs(id,user_id,status) values(v_id,p_user,'running');
      return jsonb_build_object(
        'exportedAt',now(),'format','last-walk-export-v1',
        'profile',(select jsonb_build_object('displayName',display_name,'createdAt',created_at,'onboardedAt',onboarded_at)
          from public.profiles where user_id=p_user),
        'pets',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'breed',breed,'traits',traits,
          'birthDate',birth_date,'adoptionDate',adoption_date,'memorialDate',memorial_date,'sex',sex,
          'lifeStatus',life_status,'appearanceNotes',appearance_notes,'representativeGenerationId',representative_generation_id,
          'createdAt',created_at) order by created_at) from public.pets where user_id=p_user and not deleting),'[]'),
        'photos',coalesce((select jsonb_agg(jsonb_build_object('id',id,'petId',pet_id,'mimeType',mime_type,
          'byteSize',byte_size,'width',width,'height',height,'createdAt',created_at) order by created_at)
          from public.pet_photos where user_id=p_user and not deleting),'[]'),
        'generations',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'petId',g.pet_id,'style',s.name,
          'styleVersion',s.version,'parentId',g.parent_id,'status',g.status,'options',g.options,'provider',g.provider,
          'model',g.model,'mode',g.mode,'createdAt',g.created_at,'finishedAt',g.finished_at,
          'inputPhotoIds',(select jsonb_agg(photo_id order by position) from public.generation_inputs where generation_id=g.id),
          'feedback',(select jsonb_build_object('similarity',f.similarity,'styleScore',f.style_score,'note',f.note)
            from public.generation_feedback f where f.generation_id=g.id)) order by g.created_at)
          from public.generations g join public.styles s on s.id=g.style_id
          where g.user_id=p_user and g.status<>'deleting'),'[]'),
        'memories',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'petId',m.pet_id,'title',m.title,'body',m.body,
          'eventDate',m.event_date,'createdAt',m.created_at,'updatedAt',m.updated_at,
          'media',(select coalesce(jsonb_agg(jsonb_build_object('id',mm.id,'position',mm.position,'width',mm.width,
            'height',mm.height) order by mm.position),'[]') from public.memory_media mm
            where mm.memory_id=m.id and mm.state='ready')) order by m.event_date nulls last, m.created_at)
          from public.memories m where m.user_id=p_user and m.status='ready'),'[]'),
        'letters',coalesce((select jsonb_agg(jsonb_build_object('id',id,'petId',pet_id,'title',title,'body',body,
          'writtenOn',written_on,'createdAt',created_at,'updatedAt',updated_at) order by written_on, created_at)
          from public.letters where user_id=p_user),'[]'),
        'consents',coalesce((select jsonb_agg(jsonb_build_object('policyVersion',policy_version,'scope',scope,
          'acceptedAt',accepted_at,'withdrawnAt',withdrawn_at) order by accepted_at)
          from public.consents where user_id=p_user),'[]'));
    when 'export_finish' then
      update public.export_jobs set status=case when p_data->>'path' is null then 'failed' else 'succeeded' end,
        output_path=p_data->>'path', byte_size=(p_data->>'size')::bigint, expires_at=now()+interval '24 hours'
        where id=v_id and user_id=p_user and status='running';
      if not found then raise exception 'NOT_FOUND'; end if;
      return public.last_walk_privacy('export',p_user,jsonb_build_object('id',v_id));
    when 'export' then
      perform public.last_walk_active(p_user);
      select jsonb_build_object('id',id,'status',status,'expiresAt',expires_at,'createdAt',created_at,
        'byteSize',byte_size,'path',output_path) into v_result
        from public.export_jobs where id=v_id and user_id=p_user and expires_at>now();
      if v_result is null then raise exception 'NOT_FOUND'; end if;
      return v_result;
    when 'exports' then
      perform public.last_walk_active(p_user);
      return coalesce((select jsonb_agg(jsonb_build_object('id',id,'status',status,'expiresAt',expires_at,
        'createdAt',created_at,'byteSize',byte_size) order by created_at desc)
        from (select * from public.export_jobs where user_id=p_user and expires_at>now()
          order by created_at desc limit 5) x),'[]');
    else raise exception 'INVALID';
  end case;
end;
$$;

revoke all on function public.last_walk(text,uuid,jsonb), public.last_walk_pet(uuid,uuid),
  public.last_walk_generation(uuid,uuid,boolean), public.last_walk_active(uuid,text),
  public.last_walk_profile(uuid), public.last_walk_storage_used(uuid), public.last_walk_consent_active(uuid,text),
  public.last_walk_spent(date), public.last_walk_memory_json(uuid,uuid,boolean),
  public.last_walk_memory(text,uuid,jsonb), public.last_walk_admin_role(uuid),
  public.last_walk_admin(text,uuid,jsonb), public.last_walk_privacy(text,uuid,jsonb)
  from public, anon, authenticated;
grant execute on function public.last_walk(text,uuid,jsonb), public.last_walk_pet(uuid,uuid),
  public.last_walk_generation(uuid,uuid,boolean), public.last_walk_active(uuid,text),
  public.last_walk_profile(uuid), public.last_walk_storage_used(uuid), public.last_walk_consent_active(uuid,text),
  public.last_walk_spent(date), public.last_walk_memory_json(uuid,uuid,boolean),
  public.last_walk_memory(text,uuid,jsonb), public.last_walk_admin_role(uuid),
  public.last_walk_admin(text,uuid,jsonb), public.last_walk_privacy(text,uuid,jsonb)
  to service_role;
