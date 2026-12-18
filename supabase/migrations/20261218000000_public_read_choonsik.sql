-- Allow unauthenticated (anon) visitors to read choonsik@gmail.com's archive
-- Authenticated users continue to see and manage only their own records via *_owner_all policies.

create or replace function public.get_public_archive_user_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id
  from auth.users
  where lower(email) = 'choonsik@gmail.com'
  limit 1;
$$;

revoke all on function public.get_public_archive_user_id() from public;
grant execute on function public.get_public_archive_user_id() to anon;

-- Collections: public read-only for choonsik@gmail.com
drop policy if exists "collections_public_read" on public.collections;
create policy "collections_public_read" on public.collections
  for select
  to anon
  using (user_id = public.get_public_archive_user_id());

-- Tags: public read-only for choonsik@gmail.com
drop policy if exists "tags_public_read" on public.tags;
create policy "tags_public_read" on public.tags
  for select
  to anon
  using (user_id = public.get_public_archive_user_id());

-- Bookmarks: public read-only for choonsik@gmail.com
drop policy if exists "bookmarks_public_read" on public.bookmarks;
create policy "bookmarks_public_read" on public.bookmarks
  for select
  to anon
  using (user_id = public.get_public_archive_user_id());

-- Bookmark Tags: public read-only for choonsik@gmail.com
drop policy if exists "bookmark_tags_public_read" on public.bookmark_tags;
create policy "bookmark_tags_public_read" on public.bookmark_tags
  for select
  to anon
  using (
    exists (
      select 1 from public.bookmarks b
      where b.id = bookmark_id
        and b.user_id = public.get_public_archive_user_id()
    )
  );
