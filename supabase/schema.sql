-- SaveSave Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Supabase Dashboard > SQL Editor에 전체 내용을 붙여넣고 Run 하세요.

-- 1. Collections (폴더/컬렉션)
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  icon text not null default 'folder',
  color text not null default '#2563EB',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_collections_user_id on public.collections(user_id);

-- 2. Tags (사용자별 태그)
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique(user_id, name)
);

create index if not exists idx_tags_user_id on public.tags(user_id);

-- 3. Bookmarks (SNS & URL 아카이브 항목)
create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  url text not null,
  title text not null,
  description text,
  archived_content text,
  thumbnail_url text,
  favicon_url text,
  site_name text,
  source_type text not null default 'WEB' check (source_type in ('THREADS', 'X', 'INSTAGRAM', 'YOUTUBE', 'WEB')),
  author_name text,
  author_handle text,
  author_avatar text,
  status text not null default 'UNREAD' check (status in ('UNREAD', 'READ')),
  is_favorite boolean not null default false,
  memo text,
  collection_id uuid references public.collections(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists idx_bookmarks_user_created on public.bookmarks(user_id, created_at desc);
create index if not exists idx_bookmarks_user_status on public.bookmarks(user_id, status);
create index if not exists idx_bookmarks_user_source on public.bookmarks(user_id, source_type);
create index if not exists idx_bookmarks_user_collection on public.bookmarks(user_id, collection_id);
create index if not exists idx_bookmarks_user_favorite on public.bookmarks(user_id, is_favorite);

-- 4. Bookmark <-> Tag 매핑 테이블
create table if not exists public.bookmark_tags (
  bookmark_id uuid not null references public.bookmarks(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (bookmark_id, tag_id)
);

create index if not exists idx_bookmark_tags_tag_id on public.bookmark_tags(tag_id);

-- updated_at 자동 갱신 트리거
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_collections_updated_at on public.collections;
create trigger trg_collections_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

drop trigger if exists trg_bookmarks_updated_at on public.bookmarks;
create trigger trg_bookmarks_updated_at
  before update on public.bookmarks
  for each row execute function public.set_updated_at();

-- ============================================================
-- Row Level Security (RLS) 정책 — 본인 데이터만 조회/수정/삭제
-- ============================================================
alter table public.collections enable row level security;
alter table public.tags enable row level security;
alter table public.bookmarks enable row level security;
alter table public.bookmark_tags enable row level security;

-- Collections policies
drop policy if exists "collections_owner_all" on public.collections;
create policy "collections_owner_all" on public.collections
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Tags policies
drop policy if exists "tags_owner_all" on public.tags;
create policy "tags_owner_all" on public.tags
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Bookmarks policies
drop policy if exists "bookmarks_owner_all" on public.bookmarks;
create policy "bookmarks_owner_all" on public.bookmarks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Bookmark Tags policies (소유한 북마크와 태그만 연결 가능)
drop policy if exists "bookmark_tags_owner_all" on public.bookmark_tags;
create policy "bookmark_tags_owner_all" on public.bookmark_tags
  for all
  using (
    exists (
      select 1 from public.bookmarks b
      where b.id = bookmark_id and b.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.bookmarks b
      where b.id = bookmark_id and b.user_id = auth.uid()
    )
    and exists (
      select 1 from public.tags t
      where t.id = tag_id and t.user_id = auth.uid()
    )
  );

-- ============================================================
-- 공개 아카이브 읽기 전용 정책 (비로그인 anon 사용자 → choonsik@gmail.com)
-- ============================================================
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

drop policy if exists "collections_public_read" on public.collections;
create policy "collections_public_read" on public.collections
  for select
  to anon
  using (user_id = public.get_public_archive_user_id());

drop policy if exists "tags_public_read" on public.tags;
create policy "tags_public_read" on public.tags
  for select
  to anon
  using (user_id = public.get_public_archive_user_id());

drop policy if exists "bookmarks_public_read" on public.bookmarks;
create policy "bookmarks_public_read" on public.bookmarks
  for select
  to anon
  using (user_id = public.get_public_archive_user_id());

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
