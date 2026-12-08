create type public.app_role as enum ('admin', 'student');

-- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- user_roles
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "People see themselves, admins see everyone"
on public.profiles for select to authenticated
using ((select auth.uid()) = id or (select public.has_role((select auth.uid()), 'admin')));

create policy "People rename themselves"
on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Own roles or admin can read roles"
on public.user_roles for select to authenticated
using ((select auth.uid()) = user_id or (select public.has_role((select auth.uid()), 'admin')));

create policy "Admins add roles"
on public.user_roles for insert to authenticated
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins remove roles"
on public.user_roles for delete to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

-- rooms
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  building text not null default '',
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.rooms to authenticated;
grant all on public.rooms to service_role;
alter table public.rooms enable row level security;

create policy "Signed-in people read rooms" on public.rooms for select to authenticated using (true);
create policy "Admins add rooms" on public.rooms for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins edit rooms" on public.rooms for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete rooms" on public.rooms for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- courses
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  instructor_name text not null default '',
  room_id uuid references public.rooms(id) on delete set null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now()
);
create index courses_room_id_idx on public.courses (room_id);
create index courses_day_start_idx on public.courses (day_of_week, start_time);
grant select, insert, update, delete on public.courses to authenticated;
grant all on public.courses to service_role;
alter table public.courses enable row level security;

create policy "Signed-in people read classes" on public.courses for select to authenticated using (true);
create policy "Admins add classes" on public.courses for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins edit classes" on public.courses for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete classes" on public.courses for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- enrollments
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (student_id, course_id)
);
create index enrollments_course_id_idx on public.enrollments (course_id);
grant select, insert, delete on public.enrollments to authenticated;
grant all on public.enrollments to service_role;
alter table public.enrollments enable row level security;

create policy "Students read own classes, admins read all"
on public.enrollments for select to authenticated
using ((select auth.uid()) = student_id or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins assign classes" on public.enrollments for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins unassign classes" on public.enrollments for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- signup: create profile, first account becomes admin
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(482913);
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.email, '')
  )
  on conflict (id) do nothing;

  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  else
    insert into public.user_roles (user_id, role) values (new.id, 'student') on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- example data
insert into public.rooms (id, name, building, lat, lng) values
  ('10000000-0000-0000-0000-000000000001', 'Lab 3', 'Computer Block', 27.68205, 85.31840),
  ('10000000-0000-0000-0000-000000000002', 'Room 204', 'Main Academic Building', 27.68150, 85.31905),
  ('10000000-0000-0000-0000-000000000003', 'Lecture Hall A', 'Science Block', 27.68095, 85.31800),
  ('10000000-0000-0000-0000-000000000004', 'Studio 1', 'Design Block', 27.68240, 85.31950),
  ('10000000-0000-0000-0000-000000000005', 'Seminar Room', 'Library', 27.68120, 85.31985),
  ('10000000-0000-0000-0000-000000000006', 'Physics Lab', 'Science Block', 27.68070, 85.31860);

insert into public.courses (code, name, instructor_name, room_id, day_of_week, start_time, end_time) values
  ('CS101', 'Introduction to Programming', 'Dr. Anita Gurung', '10000000-0000-0000-0000-000000000001', 0, '09:00', '10:30'),
  ('MTH110', 'Calculus I', 'Prof. Ramesh Adhikari', '10000000-0000-0000-0000-000000000002', 0, '11:00', '12:30'),
  ('PHY120', 'Physics for Engineers', 'Dr. Sunita Karki', '10000000-0000-0000-0000-000000000006', 1, '10:00', '11:30'),
  ('ENG105', 'Technical Communication', 'Ms. Prerana Thapa', '10000000-0000-0000-0000-000000000005', 1, '13:00', '14:00'),
  ('CS101', 'Introduction to Programming', 'Dr. Anita Gurung', '10000000-0000-0000-0000-000000000001', 2, '09:00', '10:30'),
  ('DES130', 'Design Fundamentals', 'Mr. Bibek Maharjan', '10000000-0000-0000-0000-000000000004', 3, '14:00', '16:00'),
  ('MTH110', 'Calculus I', 'Prof. Ramesh Adhikari', '10000000-0000-0000-0000-000000000002', 4, '11:00', '12:30'),
  ('CS150', 'Data Structures', 'Dr. Nabin Shrestha', '10000000-0000-0000-0000-000000000003', 5, '10:00', '11:30');