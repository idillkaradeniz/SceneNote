-- SceneNote · movie_entries table and Row Level Security
-- Owner: Cihad. Contract: docs/data.md
-- Run once in the Supabase SQL Editor (or with `supabase db push`).

create table public.movie_entries (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null default auth.uid()
                            references auth.users (id) on delete cascade,
  title         text        not null
                            check (char_length(btrim(title)) between 1 and 200),
  release_year  integer     not null
                            check (release_year between 1888 and 2100),
  genre         text        not null
                            check (genre in ('Action', 'Animation', 'Comedy', 'Documentary', 'Drama',
                                             'Horror', 'Romance', 'Sci-Fi', 'Thriller')),
  watched_on    date        not null,
  rating        integer     not null
                            check (rating between 1 and 10),
  note          text        check (note is null or char_length(note) <= 280),
  created_at    timestamptz not null default now()
);

comment on table public.movie_entries is 'SceneNote diary entries. Each row belongs to one auth user (RLS).';

-- listEntries() reads one user's rows, newest first.
create index movie_entries_user_created_idx
  on public.movie_entries (user_id, created_at desc);

-- Privileges: signed-out clients get nothing; signed-in users may only change form fields.
revoke all on table public.movie_entries from anon, authenticated;
grant select, delete on table public.movie_entries to authenticated;
grant insert (user_id, title, release_year, genre, watched_on, rating, note)
  on table public.movie_entries to authenticated;
grant update (title, release_year, genre, watched_on, rating, note)
  on table public.movie_entries to authenticated;

-- Row Level Security: a row is visible and writable only by its owner.
alter table public.movie_entries enable row level security;

create policy "Owners read their entries"
  on public.movie_entries for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Owners add their entries"
  on public.movie_entries for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Owners update their entries"
  on public.movie_entries for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Owners delete their entries"
  on public.movie_entries for delete
  to authenticated
  using ((select auth.uid()) = user_id);
