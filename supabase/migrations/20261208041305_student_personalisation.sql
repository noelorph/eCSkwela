create table public.student_interests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  text text not null check (private.nonblank_learning_text(text) is not null
    and private.nonblank_learning_text(text) = text),
  topic_id uuid references public.topics(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.student_claimed_skills (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  text text not null check (private.nonblank_learning_text(text) is not null
    and private.nonblank_learning_text(text) = text),
  topic_id uuid references public.topics(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

create index student_interests_student_idx on public.student_interests (student_id);
create index student_claimed_skills_student_idx on public.student_claimed_skills (student_id);

create function private.advance_personalisation_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Each successful edit must retire its prior revision even at the same clock tick.
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

revoke all on function private.advance_personalisation_revision() from public, anon, authenticated, service_role;
grant execute on function private.nonblank_learning_text(text) to authenticated;

create trigger student_interests_revision_before_update
before update on public.student_interests
for each row execute function private.advance_personalisation_revision();

create trigger student_claimed_skills_revision_before_update
before update on public.student_claimed_skills
for each row execute function private.advance_personalisation_revision();

alter table public.student_interests enable row level security;
alter table public.student_claimed_skills enable row level security;

revoke all on public.student_interests, public.student_claimed_skills from public, anon, authenticated, service_role;
grant select, delete on public.student_interests, public.student_claimed_skills to authenticated;
grant insert (id, text, topic_id), update (text, topic_id)
  on public.student_interests, public.student_claimed_skills to authenticated;

create policy student_interests_owned on public.student_interests for all to authenticated
using (student_id = (select auth.uid()) and (select private.current_access_role()) = 'student')
with check (student_id = (select auth.uid()) and (select private.current_access_role()) = 'student');

create policy student_claimed_skills_owned on public.student_claimed_skills for all to authenticated
using (student_id = (select auth.uid()) and (select private.current_access_role()) = 'student')
with check (student_id = (select auth.uid()) and (select private.current_access_role()) = 'student');

notify pgrst, 'reload schema';
