-- SceneNote · minimal stand-in for Supabase's auth schema and roles.
-- ONLY for a local, throwaway Postgres (e.g. Docker) so the migration and
-- rls_check.sql can run outside Supabase. Never run this on the Supabase project.

create role anon nologin;
create role authenticated nologin;
grant usage on schema public to anon, authenticated;

create schema auth;
grant usage on schema auth to anon, authenticated;

create table auth.users (
  id    uuid primary key,
  email text
);

-- Same behaviour as Supabase's auth.uid(): the "sub" claim of the request JWT.
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(
    coalesce(current_setting('request.jwt.claim.sub', true),
             current_setting('request.jwt.claims', true)::jsonb ->> 'sub'),
    '')::uuid
$$;
