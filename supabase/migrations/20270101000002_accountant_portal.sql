-- Accountant read-only grants; never add accountant to members/company_state policies.
-- Existing company_state contains operational/private data, so expose only financial projections.
create schema if not exists zoco_accounting_private;
revoke all on schema zoco_accounting_private from public, anon, authenticated;
grant usage on schema zoco_accounting_private to authenticated;

create table if not exists zoco_accounting_private.grants (
  id uuid primary key default gen_random_uuid(),
  company_id text not null references public.companies(id) on delete cascade,
  accountant_id uuid not null references auth.users(id) on delete cascade,
  authorized_email text not null,
  granted_by uuid not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique(company_id,accountant_id)
);
alter table zoco_accounting_private.grants enable row level security;
revoke all on zoco_accounting_private.grants from public, anon, authenticated;
create index if not exists zoco_accountant_active_idx on zoco_accounting_private.grants(accountant_id,company_id) where revoked_at is null;

create or replace function zoco_accounting_private.actor_email() returns text
language sql stable security definer set search_path='' as $$
  select lower(u.email) from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.banned_until is null;
$$;
create or replace function zoco_accounting_private.is_owner(p_company text) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists(select 1 from public.members m where m.user_id=auth.uid() and m.company_id=p_company and upper(m.role)='OWNER') and zoco_accounting_private.actor_email() is not null;
$$;
create or replace function zoco_accounting_private.may_read(p_company text) returns boolean
language sql stable security definer set search_path='' as $$
  select zoco_accounting_private.actor_email() is not null and (zoco_accounting_private.is_owner(p_company) or exists(
    select 1 from zoco_accounting_private.grants g where g.company_id=p_company and g.accountant_id=auth.uid() and g.revoked_at is null
  ));
$$;

create or replace function zoco_accounting_private.list_clients() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if zoco_accounting_private.actor_email() is null then raise exception 'Cuenta de correo confirmada requerida' using errcode='42501';end if;
  select coalesce(jsonb_agg(jsonb_build_object('company_id',c.id,'name',coalesce(nullif(s.data#>>'{company,name}',''),c.name),'owner',zoco_accounting_private.is_owner(c.id)) order by c.name,c.id),'[]'::jsonb)
  into result from public.companies c left join public.company_state s on s.company_id=c.id
  where zoco_accounting_private.may_read(c.id);
  return result;
end $$;

create or replace function zoco_accounting_private.list_grants(p_company text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not zoco_accounting_private.is_owner(p_company) then raise exception 'Solo el propietario administra accesos' using errcode='42501';end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'email',g.authorized_email,'granted_at',g.granted_at,'revoked_at',g.revoked_at) order by g.granted_at desc)
  from zoco_accounting_private.grants g where g.company_id=p_company),'[]'::jsonb);
end $$;
create or replace function zoco_accounting_private.authorize(p_company text,p_email text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_uid uuid; v_email text:=lower(trim(p_email)); v_id uuid;
begin
  if not zoco_accounting_private.is_owner(p_company) then raise exception 'Solo el propietario administra accesos' using errcode='42501';end if;
  if v_email is null or length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Correo inválido' using errcode='22023';end if;
  select id into v_uid from auth.users where lower(email)=v_email and email_confirmed_at is not null and banned_until is null limit 1;
  if v_uid is null then return jsonb_build_object('ok',false,'error','El contador necesita una cuenta ZoCo con ese correo confirmado.');end if;
  if v_uid=auth.uid() then return jsonb_build_object('ok',false,'error','Ya tienes acceso como propietario.');end if;
  insert into zoco_accounting_private.grants(company_id,accountant_id,authorized_email,granted_by)
  values(p_company,v_uid,v_email,auth.uid())
  on conflict(company_id,accountant_id) do update set revoked_at=null,authorized_email=excluded.authorized_email,granted_by=excluded.granted_by,granted_at=now()
  returning id into v_id;
  return jsonb_build_object('ok',true,'id',v_id);
end $$;
create or replace function zoco_accounting_private.revoke_access(p_company text,p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not zoco_accounting_private.is_owner(p_company) then raise exception 'Solo el propietario administra accesos' using errcode='42501';end if;
  update zoco_accounting_private.grants set revoked_at=now() where company_id=p_company and id=p_id and revoked_at is null;
  return jsonb_build_object('ok',found);
end $$;

-- Return no arbitrary JSON blobs or personal user/customer details. Each projection is allowlisted.
create or replace function zoco_accounting_private.financial_snapshot(p_company text,p_start timestamptz,p_end timestamptz) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare st jsonb; ts timestamptz; nm text; s_from text; s_to text; data_sales jsonb; data_returns jsonb; data_expenses jsonb; data_purchases jsonb; data_cash jsonb;
begin
  if not zoco_accounting_private.may_read(p_company) then raise exception 'Acceso contable no autorizado' using errcode='42501';end if;
  if p_start is null or p_end is null or p_end<=p_start or p_end-p_start>interval '32 days' then raise exception 'Selecciona un mes válido' using errcode='22023';end if;
  s_from:=to_char(p_start at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  s_to:=to_char(p_end at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  select s.data,s.updated_at,c.name into st,ts,nm from public.companies c left join public.company_state s on s.company_id=c.id where c.id=p_company;
  if not found then raise exception 'Negocio no disponible' using errcode='42501';end if;
  st:=coalesce(st,'{}'::jsonb);
  select coalesce(jsonb_agg(x),'[]'::jsonb) into data_sales from (
    select jsonb_build_object('id',a->>'id','code',a->>'code','date',a->>'date','branch',a->>'branchName',
      'total',a->'total','subtotal',a->'subtotal','discount',a->'discount','method',a->>'method',
      'status',a->>'status','refunded',a->'refunded','cancelledAt',a->>'cancelledAt',
      'payments',coalesce((select jsonb_agg(jsonb_build_object('method',p->>'method','amount',p->'amount'))
        from jsonb_array_elements(case when jsonb_typeof(a->'payments')='array' then a->'payments' else '[]'::jsonb end) p),'[]'::jsonb)) x
    from jsonb_array_elements(case when jsonb_typeof(st->'sales')='array' then st->'sales' else '[]'::jsonb end) a
    where a->>'date'>=s_from and a->>'date'<s_to order by a->>'date' desc limit 5001) q;
  select coalesce(jsonb_agg(x),'[]'::jsonb) into data_returns from (
    select jsonb_build_object('date',a->>'date','total',a->'total','method',a->>'method','saleId',a->>'saleId','branchId',a->>'branchId') x
    from jsonb_array_elements(case when jsonb_typeof(st->'returns')='array' then st->'returns' else '[]'::jsonb end) a
    where a->>'date'>=s_from and a->>'date'<s_to order by a->>'date' desc limit 5001) q;
  select coalesce(jsonb_agg(x),'[]'::jsonb) into data_expenses from (
    select jsonb_build_object('date',a->>'date','paidAt',a->>'paidAt','name',left(a->>'name',200),'amount',a->'amount','paid',a->'paid','branchId',a->>'branchId') x
    from jsonb_array_elements(case when jsonb_typeof(st->'expenses')='array' then st->'expenses' else '[]'::jsonb end) a
    where (a->>'date'>=s_from and a->>'date'<s_to) or (a->>'paidAt'>=s_from and a->>'paidAt'<s_to) order by a->>'date' desc limit 5001) q;
  select coalesce(jsonb_agg(x),'[]'::jsonb) into data_purchases from (
    select jsonb_build_object('date',coalesce(a->>'date',a->>'createdAt'),'folio',a->>'folio','supplier',left(coalesce(a->>'supplierName',a->>'supplier'),200),
      'total',coalesce(a->'total',a->'amount'),'status',a->>'status','branchId',a->>'branchId',
      'payments',coalesce((select jsonb_agg(jsonb_build_object('date',coalesce(p->>'at',p->>'date'),'amount',p->'amount'))
        from jsonb_array_elements(case when jsonb_typeof(a->'payments')='array' then a->'payments' else '[]'::jsonb end) p
        where coalesce(p->>'at',p->>'date')>=s_from and coalesce(p->>'at',p->>'date')<s_to),'[]'::jsonb)) x
    from jsonb_array_elements(case when jsonb_typeof(st->'purchases')='array' then st->'purchases' else '[]'::jsonb end) a
    where (coalesce(a->>'date',a->>'createdAt')>=s_from and coalesce(a->>'date',a->>'createdAt')<s_to)
      or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(a->'payments')='array' then a->'payments' else '[]'::jsonb end) p where coalesce(p->>'at',p->>'date')>=s_from and coalesce(p->>'at',p->>'date')<s_to)
    order by coalesce(a->>'date',a->>'createdAt') desc limit 5001) q;
  select coalesce(jsonb_agg(x),'[]'::jsonb) into data_cash from (
    select jsonb_build_object('date',a->>'date','type',a->>'type','amount',a->'amount','origin',a->>'origin','note',left(a->>'note',150),'branchId',a->>'branchId') x
    from jsonb_array_elements(case when jsonb_typeof(st->'cashMovements')='array' then st->'cashMovements' else '[]'::jsonb end) a
    where a->>'date'>=s_from and a->>'date'<s_to order by a->>'date' desc limit 5001) q;
  return jsonb_build_object('company_id',p_company,'name',coalesce(nullif(st#>>'{company,name}',''),nm),
    'rfc',coalesce(st#>>'{company,legalId}',''),'updated_at',ts,'sales',data_sales,'returns',data_returns,
    'expenses',data_expenses,'purchases',data_purchases,'cash',data_cash,
    'truncated',greatest(jsonb_array_length(data_sales),jsonb_array_length(data_returns),jsonb_array_length(data_expenses),jsonb_array_length(data_purchases),jsonb_array_length(data_cash))>5000);
end $$;

-- Only wrappers are in the exposed API schema; all authorization happens in private functions.
create or replace function public.zoco_accounting_clients() returns jsonb language sql stable security invoker set search_path='' as $$select zoco_accounting_private.list_clients()$$;
create or replace function public.zoco_accounting_grants(p_company text) returns jsonb language sql stable security invoker set search_path='' as $$select zoco_accounting_private.list_grants(p_company)$$;
create or replace function public.zoco_accounting_authorize(p_company text,p_email text) returns jsonb language sql security invoker set search_path='' as $$select zoco_accounting_private.authorize(p_company,p_email)$$;
create or replace function public.zoco_accounting_revoke(p_company text,p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select zoco_accounting_private.revoke_access(p_company,p_id)$$;
create or replace function public.zoco_accounting_snapshot(p_company text,p_start timestamptz,p_end timestamptz) returns jsonb language sql stable security invoker set search_path='' as $$select zoco_accounting_private.financial_snapshot(p_company,p_start,p_end)$$;

revoke execute on all functions in schema zoco_accounting_private from public, anon, authenticated;
grant execute on function zoco_accounting_private.list_clients(),zoco_accounting_private.list_grants(text),zoco_accounting_private.authorize(text,text),zoco_accounting_private.revoke_access(text,uuid),zoco_accounting_private.financial_snapshot(text,timestamptz,timestamptz) to authenticated;
revoke all on function public.zoco_accounting_clients(),public.zoco_accounting_grants(text),public.zoco_accounting_authorize(text,text),public.zoco_accounting_revoke(text,uuid),public.zoco_accounting_snapshot(text,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.zoco_accounting_clients(),public.zoco_accounting_grants(text),public.zoco_accounting_authorize(text,text),public.zoco_accounting_revoke(text,uuid),public.zoco_accounting_snapshot(text,timestamptz,timestamptz) to authenticated;
