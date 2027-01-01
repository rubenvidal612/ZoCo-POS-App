-- Independent affiliate identity; no billing, commissions, or payouts are enabled here.
create table if not exists public.zoco_affiliate_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
 code text unique not null default ('ZC-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16))) check (code ~ '^ZC-[A-F0-9]{16}$'),
 public_label text not null default '' check (char_length(public_label)<=70),
 created_at timestamptz not null default now()
);
alter table public.zoco_affiliate_profiles enable row level security;
revoke all on public.zoco_affiliate_profiles from public, anon, authenticated;
grant select (code,public_label,created_at), insert (public_label), update (public_label) on public.zoco_affiliate_profiles to authenticated;
drop policy if exists affiliate_own_select on public.zoco_affiliate_profiles;
create policy affiliate_own_select on public.zoco_affiliate_profiles for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists affiliate_own_insert on public.zoco_affiliate_profiles;
create policy affiliate_own_insert on public.zoco_affiliate_profiles for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists affiliate_own_update on public.zoco_affiliate_profiles;
create policy affiliate_own_update on public.zoco_affiliate_profiles for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create table if not exists public.zoco_affiliate_referrals (
 referred_user uuid primary key references auth.users(id) on delete cascade,
 affiliate_id uuid not null references public.zoco_affiliate_profiles(user_id) on delete cascade,
 created_at timestamptz not null default now(),
 check (referred_user<>affiliate_id)
);
create index if not exists zoco_affiliate_referrals_by_owner on public.zoco_affiliate_referrals(affiliate_id,created_at);
alter table public.zoco_affiliate_referrals enable row level security;
revoke all on public.zoco_affiliate_referrals from public, anon, authenticated;
grant select (created_at) on public.zoco_affiliate_referrals to authenticated;
drop policy if exists affiliate_own_referrals on public.zoco_affiliate_referrals;
create policy affiliate_own_referrals on public.zoco_affiliate_referrals for select to authenticated using (affiliate_id=(select auth.uid()));

-- Only exposes the optional label deliberately chosen by the affiliate, not account information.
create or replace function public.zoco_affiliate_public_label(p_code text)
returns text language sql stable security definer set search_path='' as $$
 select public_label from public.zoco_affiliate_profiles where code=upper(p_code) and p_code ~* '^ZC-[A-F0-9]{16}$'
$$;
revoke all on function public.zoco_affiliate_public_label(text) from public,anon,authenticated;
grant execute on function public.zoco_affiliate_public_label(text) to anon,authenticated;

-- An authenticated new account can claim a referral once. No paid status is written.
create or replace function public.zoco_affiliate_claim(p_code text)
returns text language plpgsql security definer set search_path='' as $$
declare
 v_user uuid := auth.uid();
 v_aff uuid;
begin
 if v_user is null then return 'signin_required'; end if;
 if exists(select 1 from public.zoco_affiliate_referrals where referred_user=v_user) then return 'already'; end if;
 if not exists(select 1 from auth.users where id=v_user and created_at>=now()-interval '7 days' and email_confirmed_at is not null) then return 'not_new'; end if;
 select user_id into v_aff from public.zoco_affiliate_profiles where code=upper(p_code) and p_code ~* '^ZC-[A-F0-9]{16}$';
 if v_aff is null then return 'invalid'; end if;
 if v_aff=v_user then return 'self'; end if;
 insert into public.zoco_affiliate_referrals(referred_user,affiliate_id) values(v_user,v_aff) on conflict(referred_user) do nothing;
 return 'registered';
end
$$;
revoke all on function public.zoco_affiliate_claim(text) from public,anon,authenticated;
grant execute on function public.zoco_affiliate_claim(text) to authenticated;
