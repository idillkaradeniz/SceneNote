-- SceneNote · RLS ownership check for movie_entries (FR-01)
-- Runs inside one transaction and rolls back, so it leaves no rows behind.
-- Where: Supabase SQL Editor after the migration, or a local Postgres with
-- supabase/tests/local_auth_stub.sql loaded first (see docs/data.md).
-- Every check raises an exception when it fails; a clean run ends with "RLS check passed".

begin;

-- Two throwaway users. A owns the entries, B tries to reach them.
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-00000000000a', 'rls-a@example.test'),
  ('00000000-0000-4000-a000-00000000000b', 'rls-b@example.test');

-- ── Signed out (anon) ─────────────────────────────────────────────
set local role anon;
do $$
begin
  begin
    perform 1 from public.movie_entries;
    raise exception 'FAIL: anon could read movie_entries';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ── A signs in and writes ─────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.movie_entries (title, release_year, genre, watched_on, rating, note)
values ('Arrival', 2016, 'Sci-Fi', '2026-10-14', 9, 'Thoughtful sci-fi, memorable ending.');

do $$
declare n int; owner uuid;
begin
  select count(*), min(user_id::text)::uuid into n, owner from public.movie_entries;
  if n <> 1 then raise exception 'FAIL: A should see 1 entry, saw %', n; end if;
  if owner <> '00000000-0000-4000-a000-00000000000a' then raise exception 'FAIL: user_id not taken from session'; end if;

  -- Constraints reject bad form values.
  begin
    insert into public.movie_entries (title, release_year, genre, watched_on, rating) values ('Bad', 2016, 'Sci-Fi', '2026-10-14', 11);
    raise exception 'FAIL: rating 11 accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.movie_entries (title, release_year, genre, watched_on, rating) values ('   ', 2016, 'Sci-Fi', '2026-10-14', 5);
    raise exception 'FAIL: blank title accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.movie_entries (title, release_year, genre, watched_on, rating) values ('Bad', 2016, 'Western', '2026-10-14', 5);
    raise exception 'FAIL: unknown genre accepted';
  exception when check_violation then null;
  end;

  -- A cannot move an entry to B or rewrite created_at.
  begin
    update public.movie_entries set user_id = '00000000-0000-4000-a000-00000000000b';
    raise exception 'FAIL: A could change user_id';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.movie_entries set created_at = now() - interval '1 year';
    raise exception 'FAIL: A could change created_at';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ── B signs in and tries A's entry ────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

do $$
declare n int; a_id uuid;
begin
  -- B knows A's id (as if copied from a URL) but cannot read it.
  reset role;
  select id into a_id from public.movie_entries where title = 'Arrival';
  set local role authenticated;
  if a_id is null then raise exception 'FAIL: test setup could not find A''s entry'; end if;

  select count(*) into n from public.movie_entries;
  if n <> 0 then raise exception 'FAIL: B saw % of A''s entries', n; end if;
  select count(*) into n from public.movie_entries where id = a_id;
  if n <> 0 then raise exception 'FAIL: B read A''s entry by id'; end if;

  update public.movie_entries set rating = 1 where id = a_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B updated A''s entry'; end if;

  delete from public.movie_entries where id = a_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B deleted A''s entry'; end if;

  -- B cannot add a row in A's name.
  begin
    insert into public.movie_entries (user_id, title, release_year, genre, watched_on, rating)
    values ('00000000-0000-4000-a000-00000000000a', 'Planted', 2020, 'Drama', '2026-10-14', 5);
    raise exception 'FAIL: B inserted a row owned by A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ── A's entry is untouched; A can edit and delete it ──────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

do $$
declare n int; r int;
begin
  select rating into r from public.movie_entries where title = 'Arrival';
  if r <> 9 then raise exception 'FAIL: A''s rating changed to %', r; end if;

  update public.movie_entries set rating = 7 where title = 'Arrival';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: A could not update own entry'; end if;

  delete from public.movie_entries where title = 'Arrival';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: A could not delete own entry'; end if;

  raise notice 'RLS check passed';
end $$;

reset role;
rollback;
