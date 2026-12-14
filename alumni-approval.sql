-- SASS 07 alumni registration with organiser approval. Run in Supabase SQL Editor.
create table if not exists public.alumni_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null, phone text not null,
 approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
 created_at timestamptz not null default now()
);
create table if not exists public.organiser_admins (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.alumni_profiles enable row level security;
alter table public.organiser_admins enable row level security;
create or replace function public.is_reunion_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.organiser_admins where user_id=auth.uid()); $$;
create or replace function public.handle_new_alumni()
returns trigger language plpgsql security definer set search_path=public
as $$ begin
 insert into public.alumni_profiles(id,full_name,phone,approval_status)
 values(new.id,coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'Alumni member'),
 coalesce(nullif(new.raw_user_meta_data->>'phone',''),'Not provided'),'pending');
 return new;
end; $$;
drop trigger if exists on_auth_user_created_sass07 on auth.users;
create trigger on_auth_user_created_sass07 after insert on auth.users
for each row execute procedure public.handle_new_alumni();
drop policy if exists "Read own profile or organiser review" on public.alumni_profiles;
create policy "Read own profile or organiser review" on public.alumni_profiles for select to authenticated
using(auth.uid()=id or public.is_reunion_admin());
drop policy if exists "Organisers update alumni profiles" on public.alumni_profiles;
create policy "Organisers update alumni profiles" on public.alumni_profiles for update to authenticated
using(public.is_reunion_admin()) with check(public.is_reunion_admin());
revoke all on public.organiser_admins from anon,authenticated;
grant select on public.alumni_profiles to authenticated;
grant update(approval_status) on public.alumni_profiles to authenticated;
-- Register the first organiser in portal.html, then run:
-- insert into public.organiser_admins(user_id) select id from auth.users where email='ORGANISER-EMAIL';
-- Approve a member with:
-- update public.alumni_profiles set approval_status='approved'
-- where id=(select id from auth.users where email='MEMBER-EMAIL');
