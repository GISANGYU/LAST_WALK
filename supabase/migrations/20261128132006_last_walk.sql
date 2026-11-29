create table public.pets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  breed text check (char_length(breed) <= 80),
  traits text check (char_length(traits) <= 300),
  deleting boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id, user_id)
);

create table public.pet_photos (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id uuid not null,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/png', 'image/webp', 'image/jpeg')),
  byte_size integer not null check (byte_size > 0),
  width integer not null check (width between 1 and 1600),
  height integer not null check (height between 1 and 1600),
  deleting boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (pet_id,user_id) references public.pets(id,user_id),
  unique(id,pet_id,user_id),
  check (storage_path = user_id::text || '/' || pet_id::text || '/' || id::text || '.webp')
);

create table public.styles (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (slug ~ '^[a-z][a-z0-9-]{0,39}$'),
  version integer not null check (version > 0),
  name text not null check (char_length(name) between 1 and 60),
  description text not null check (char_length(description) between 1 and 240),
  prompt_template text not null check (char_length(prompt_template) between 1 and 4000),
  reference_paths text[] not null default '{}' check (cardinality(reference_paths) <= 2),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique(slug,version)
);

create table public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id uuid not null,
  style_id uuid not null references public.styles(id),
  parent_id uuid,
  request_key uuid not null,
  request_payload jsonb not null,
  provider text not null check (provider in ('openai','mock')),
  model text not null check (char_length(model) between 1 and 120),
  prompt_version integer not null check (prompt_version > 0),
  prompt_text text not null check (char_length(prompt_text) between 1 and 8000),
  options jsonb not null check (jsonb_typeof(options) = 'object'),
  status text not null check (status in ('queued','running','succeeded','failed','unknown','deleting')),
  output_path text unique,
  error_code text check (char_length(error_code) <= 80),
  provider_request_id text check (char_length(provider_request_id) <= 200),
  started_at timestamptz,
  finished_at timestamptz,
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,request_key),
  unique(id,pet_id,user_id),
  foreign key (pet_id,user_id) references public.pets(id,user_id),
  foreign key (parent_id,pet_id,user_id) references public.generations(id,pet_id,user_id) on delete restrict,
  check (status <> 'succeeded' or output_path is not null),
  check (output_path is null or output_path = user_id::text || '/' || pet_id::text || '/' || id::text || '.png')
);

create table public.generation_inputs (
  generation_id uuid not null,
  photo_id uuid not null,
  pet_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  position integer not null check (position between 0 and 2),
  created_at timestamptz not null default now(),
  primary key(generation_id,photo_id),
  unique(generation_id,position),
  foreign key (generation_id,pet_id,user_id) references public.generations(id,pet_id,user_id) on delete cascade,
  foreign key (photo_id,pet_id,user_id) references public.pet_photos(id,pet_id,user_id) on delete restrict
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  policy_version text not null check (char_length(policy_version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  scope text not null check (scope = 'pet-image-edit'),
  created_at timestamptz not null default now(),
  unique(user_id,policy_version,scope)
);

create table public.generation_feedback (
  generation_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id uuid not null,
  similarity smallint not null check (similarity between 1 and 5),
  style_score smallint not null check (style_score between 1 and 5),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (generation_id,pet_id,user_id) references public.generations(id,pet_id,user_id) on delete cascade
);

create table public.usage_daily (
  day date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempts integer not null default 0 check (attempts >= 0),
  primary key(day,user_id)
);

create table public.usage_global_daily (
  day date primary key,
  attempts integer not null default 0 check (attempts >= 0)
);

create index generations_history_idx on public.generations(user_id, created_at desc, id desc);
create index generations_pet_idx on public.generations(pet_id);
create index generations_parent_idx on public.generations(parent_id);
create index generations_style_idx on public.generations(style_id);
create index pet_photos_pet_idx on public.pet_photos(pet_id, created_at);
create index generation_inputs_photo_idx on public.generation_inputs(photo_id);
create index generation_inputs_user_idx on public.generation_inputs(user_id);
create index generation_feedback_user_idx on public.generation_feedback(user_id);
create index pet_photos_user_idx on public.pet_photos(user_id);
create index pets_user_idx on public.pets(user_id, created_at desc);
create index usage_daily_user_idx on public.usage_daily(user_id);
create unique index generations_one_active_idx on public.generations(user_id)
  where status in ('queued','running','unknown');

create function public.touch_last_walk() returns trigger language plpgsql
  set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function public.immutable_style_version() returns trigger language plpgsql
  set search_path = '' as $$
begin
  if (to_jsonb(new) - 'enabled') is distinct from (to_jsonb(old) - 'enabled') then
    raise exception 'INVALID';
  end if;
  return new;
end;
$$;

create trigger pets_touch before update on public.pets for each row execute function public.touch_last_walk();
create trigger generations_touch before update on public.generations for each row execute function public.touch_last_walk();
create trigger feedback_touch before update on public.generation_feedback for each row execute function public.touch_last_walk();
create trigger styles_immutable before update on public.styles for each row execute function public.immutable_style_version();
revoke all on function public.touch_last_walk(), public.immutable_style_version() from public, anon, authenticated;

do $$
declare name text;
begin
  foreach name in array array['pets','pet_photos','styles','generations','generation_inputs','consents',
    'generation_feedback','usage_daily','usage_global_daily'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on table public.%I from public, anon, authenticated', name);
    execute format('grant select, insert, update, delete on table public.%I to service_role', name);
  end loop;
  foreach name in array array['pets','pet_photos','generations','generation_inputs','consents','generation_feedback'] loop
    execute format('grant select on table public.%I to authenticated', name);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      name || '_select_own', name
    );
  end loop;
end;
$$;

revoke select on public.generations from authenticated;
grant select (id,user_id,pet_id,style_id,parent_id,provider,model,prompt_version,options,status,
  error_code,started_at,finished_at,created_at,updated_at) on public.generations to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
  ('pet-originals','pet-originals',false,4194304,array['image/webp']),
  ('pet-generations','pet-generations',false,25165824,array['image/png']),
  ('style-references','style-references',false,25165824,array['image/png'])
on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

create function public.last_walk_pet(p_id uuid, p_user uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id',p.id,'name',p.name,'breed',p.breed,'traits',p.traits,'deleting',p.deleting,
    'photos',coalesce((select jsonb_agg(jsonb_build_object('id',ph.id,'width',ph.width,
      'height',ph.height,'deleting',ph.deleting,'path',case when not ph.deleting then ph.storage_path end)
      order by ph.created_at,ph.id)
      from public.pet_photos ph where ph.pet_id=p.id and ph.user_id=p_user),'[]'))
  from public.pets p where p.id=p_id and p.user_id=p_user
$$;

create function public.last_walk_generation(p_id uuid, p_user uuid, p_detail boolean) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id',g.id,'petId',g.pet_id,'petName',p.name,'styleId',g.style_id,
    'styleName',s.name,'parentId',g.parent_id,'status',g.status,'options',g.options,
    'provider',g.provider,'model',g.model,'errorCode',g.error_code,'createdAt',g.created_at,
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

create function public.last_walk(p_action text, p_user uuid, p_data jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p_data->>'id')::uuid;
  v_pet_id uuid := (p_data->>'petId')::uuid;
  v_style_id uuid := (p_data->>'styleId')::uuid;
  v_parent_id uuid := (p_data->>'parentId')::uuid;
  v_day date := (now() at time zone 'UTC')::date;
  v_asset_path text;
  v_generation public.generations%rowtype;
  v_pet public.pets%rowtype;
  v_style public.styles%rowtype;
  v_photo public.pet_photos%rowtype;
  v_result jsonb;
  v_paths jsonb;
  v_gen_ids uuid[];
  v_photo_ids uuid[];
  v_payload jsonb;
  v_global_count integer;
  v_user_count integer;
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
    when 'pets' then
      return coalesce((select jsonb_agg(public.last_walk_pet(p.id,p_user) order by p.created_at desc,p.id desc)
        from public.pets p where p.user_id=p_user),'[]');
    when 'pet' then
      v_result := public.last_walk_pet(v_id,p_user);
    when 'pet_add' then
      insert into public.pets(user_id,name,breed,traits) values
        (p_user,p_data->>'name',nullif(p_data->>'breed',''),nullif(p_data->>'traits',''))
        returning id into v_id;
      return public.last_walk_pet(v_id,p_user);
    when 'styles', 'history_styles' then
      return coalesce((select jsonb_agg(jsonb_build_object('id',id,'slug',slug,'version',version,
        'name',name,'description',description,'hasReferences',cardinality(reference_paths)>0)
        order by case slug when 'npc' then 1 when 'storybook' then 2 when 'soft-3d' then 3 else 4 end,slug,version desc)
        from public.styles s where enabled or (p_action='history_styles' and exists (
          select 1 from public.generations g where g.style_id=s.id and g.user_id=p_user
        ))),'[]');
    when 'style_prompt' then
      select to_jsonb(s) into v_result from public.styles s where s.id=v_style_id;
    when 'consent' then
      insert into public.consents(user_id,policy_version,scope)
        values(p_user,p_data->>'policyVersion','pet-image-edit') on conflict do nothing;
      return '{"accepted":true}'::jsonb;
    when 'history' then
      return coalesce((select jsonb_agg(public.last_walk_generation(r.id,p_user,false)
        order by r.created_at desc,r.id desc) from (
        select id,created_at from public.generations where user_id=p_user
          and (p_data->>'status' is null or status=p_data->>'status')
          and (v_style_id is null or style_id=v_style_id)
          and (p_data->>'cursor' is null or (created_at,id)<
            ((p_data->>'cursor')::timestamptz,(p_data->>'beforeId')::uuid))
        order by created_at desc,id desc limit 21
      ) r),'[]');
    when 'generation' then
      v_result := public.last_walk_generation(v_id,p_user,true);
    when 'photo_file' then
      select to_jsonb(ph.storage_path) into v_result from public.pet_photos ph
        join public.pets p on p.id=ph.pet_id
        where ph.id=v_id and ph.user_id=p_user and not ph.deleting and not p.deleting;
    when 'output_file' then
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
    insert into public.usage_global_daily(day) values(v_day) on conflict do nothing;
    select attempts into v_global_count from public.usage_global_daily where day=v_day for update;
    insert into public.usage_daily(day,user_id) values(v_day,p_user) on conflict do nothing;
    select attempts into v_user_count from public.usage_daily where day=v_day and user_id=p_user for update;

    select * into v_generation from public.generations
      where user_id=p_user and request_key=(p_data->>'requestKey')::uuid;
    if found then
      if v_generation.request_payload is distinct from v_payload then raise exception 'CONFLICT'; end if;
      return jsonb_build_object('id',v_generation.id,'status',v_generation.status);
    end if;
  end if;

  if p_action in ('pet_update','pet_delete_begin','pet_delete_finish') then
    v_pet_id := v_id;
  elsif p_action in ('photo_delete_begin','photo_delete_finish') then
    select pet_id into v_pet_id from public.pet_photos where id=v_id and user_id=p_user;
  elsif p_action in ('claim','finalize','generation_delete_begin','generation_delete_finish','feedback','recover_one') then
    select pet_id into v_pet_id from public.generations where id=v_id and user_id=p_user;
  end if;

  select * into v_pet from public.pets where id=v_pet_id and user_id=p_user for update;
  if not found then
    if p_action in ('pet_delete_finish','generation_delete_finish','photo_delete_finish') then return 'null'; end if;
    raise exception 'NOT_FOUND';
  end if;
  if v_pet.deleting and p_action not in
     ('pet_delete_begin','pet_delete_finish','generation_delete_finish','photo_delete_finish') then
    raise exception 'BUSY';
  end if;

  case p_action
    when 'pet_update' then
      update public.pets set name=p_data->>'name',breed=nullif(p_data->>'breed',''),
        traits=nullif(p_data->>'traits','') where id=v_pet_id and user_id=p_user;
      return public.last_walk_pet(v_pet_id,p_user);
    when 'photo_add' then
      if (select count(*) from public.pet_photos where pet_id=v_pet_id and user_id=p_user) >= 3 then
        raise exception 'PHOTO_LIMIT';
      end if;
      insert into public.pet_photos(id,user_id,pet_id,storage_path,mime_type,byte_size,width,height)
      values(v_id,p_user,v_pet_id,p_data->>'path','image/webp',(p_data->>'size')::int,
        (p_data->>'width')::int,(p_data->>'height')::int) returning * into v_photo;
      return jsonb_build_object('id',v_id,'width',v_photo.width,'height',v_photo.height,'path',v_photo.storage_path);
    when 'reserve' then
      if not exists(select 1 from public.consents where user_id=p_user
          and policy_version=p_data->>'policyVersion' and scope='pet-image-edit') then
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
      if v_user_count >= (p_data->>'userLimit')::int or v_global_count >= (p_data->>'globalLimit')::int then
        raise exception 'QUOTA';
      end if;
      insert into public.generations(user_id,pet_id,style_id,parent_id,request_key,request_payload,
        provider,model,prompt_version,prompt_text,options,status)
      values(p_user,v_pet_id,v_style_id,v_parent_id,(p_data->>'requestKey')::uuid,v_payload,
        p_data->>'provider',p_data->>'model',v_style.version,p_data->>'prompt',v_payload->'options','queued')
      returning id into v_id;
      insert into public.generation_inputs(generation_id,photo_id,pet_id,user_id,position)
        select v_id,photo_id,v_pet_id,p_user,ordinality::int-1 from unnest(v_photo_ids) with ordinality t(photo_id,ordinality);
      update public.usage_global_daily set attempts=attempts+1 where day=v_day;
      update public.usage_daily set attempts=attempts+1 where day=v_day and user_id=p_user;
      return jsonb_build_object('id',v_id,'status','queued');
    when 'claim' then
      update public.generations set status='running',started_at=now(),lease_until=now()+interval '360 seconds'
        where id=v_id and user_id=p_user and status='queued' returning * into v_generation;
      if not found then
        select status into v_asset_path from public.generations where id=v_id and user_id=p_user;
        if not found then raise exception 'NOT_FOUND'; end if;
        return jsonb_build_object('status',v_asset_path,'claimed',false);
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
      where id=v_id and user_id=p_user and status='running' returning status into v_asset_path;
      if not found then raise exception 'BUSY'; end if;
      return jsonb_build_object('status',v_asset_path);
    when 'recover_one' then
      update public.generations set status=case when p_data->>'path' is not null then 'succeeded'
          when p_data->>'resolution'='failed' then 'failed' else 'unknown' end,
        output_path=p_data->>'path',error_code=case when p_data->>'path' is null then
          case when p_data->>'resolution'='failed' then 'OPERATOR_RESOLVED' else 'PROVIDER_UNKNOWN' end end,
        finished_at=now(),lease_until=null
      where id=v_id and user_id=p_user and (status='unknown' or (status='running' and lease_until<now()))
      returning status into v_asset_path;
      return to_jsonb(v_asset_path);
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
      update public.pets set deleting=true where id=v_pet_id and user_id=p_user;
      update public.generations set status='deleting' where pet_id=v_pet_id and user_id=p_user;
      update public.pet_photos set deleting=true where pet_id=v_pet_id and user_id=p_user;
      return jsonb_build_object(
        'originals',coalesce((select jsonb_agg(storage_path) from public.pet_photos where pet_id=v_pet_id and user_id=p_user),'[]'),
        'outputs',coalesce((select jsonb_agg(p_user::text||'/'||pet_id::text||'/'||id::text||'.png')
          from public.generations where pet_id=v_pet_id and user_id=p_user),'[]'));
    when 'pet_delete_finish' then
      if not v_pet.deleting then return 'null'; end if;
      update public.generations set parent_id=null where pet_id=v_pet_id and user_id=p_user and parent_id is not null;
      delete from public.generations where pet_id=v_pet_id and user_id=p_user;
      delete from public.pet_photos where pet_id=v_pet_id and user_id=p_user;
      delete from public.pets where id=v_pet_id and user_id=p_user;
      return 'null';
    else raise exception 'INVALID';
  end case;
end;
$$;

revoke all on function public.last_walk(text,uuid,jsonb), public.last_walk_pet(uuid,uuid),
  public.last_walk_generation(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.last_walk(text,uuid,jsonb), public.last_walk_pet(uuid,uuid),
  public.last_walk_generation(uuid,uuid,boolean) to service_role;

