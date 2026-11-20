-- Keep the reviewer identity and review timestamp in the immutable record.
-- Public applicant reads retain the existing RLS policy and safe fields.
revoke select on public.account_applications from authenticated;
grant select (id, profile_id, requested_role, status, created_at)
  on public.account_applications to authenticated;
