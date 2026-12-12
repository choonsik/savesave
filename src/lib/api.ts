import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  BookmarkItem,
  BookmarkStatus,
  CollectionItem,
  ExtractedMetadata,
  SourceType,
  TagItem,
} from "@/lib/types";

interface DbCollectionRow {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  bookmarks?: { count: number }[];
}

interface DbTagRow {
  id: string;
  name: string;
  bookmark_tags?: { count: number }[];
}

interface DbBookmarkRow {
  id: string;
  url: string;
  title: string;
  description: string | null;
  archived_content: string | null;
  thumbnail_url: string | null;
  favicon_url: string | null;
  site_name: string | null;
  source_type: SourceType;
  author_name: string | null;
  author_handle: string | null;
  author_avatar: string | null;
  status: BookmarkStatus;
  is_favorite: boolean;
  memo: string | null;
  collection_id: string | null;
  created_at: string;
  updated_at: string;
  read_at: string | null;
  collection: {
    id: string;
    name: string;
    icon: string;
    color: string;
  } | null;
  bookmark_tags?: {
    tag: {
      id: string;
      name: string;
    } | null;
  }[];
}

function mapBookmark(row: DbBookmarkRow): BookmarkItem {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    description: row.description,
    archivedContent: row.archived_content,
    thumbnailUrl: row.thumbnail_url,
    faviconUrl: row.favicon_url,
    siteName: row.site_name,
    sourceType: row.source_type,
    authorName: row.author_name,
    authorHandle: row.author_handle,
    authorAvatar: row.author_avatar,
    status: row.status,
    isFavorite: row.is_favorite,
    memo: row.memo,
    collectionId: row.collection_id,
    collection: row.collection ?? null,
    tags: (row.bookmark_tags ?? [])
      .filter((bt): bt is { tag: { id: string; name: string } } => Boolean(bt.tag))
      .map((bt) => ({ tag: bt.tag })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    readAt: row.read_at,
  };
}

const BOOKMARK_SELECT = `
  id,
  url,
  title,
  description,
  archived_content,
  thumbnail_url,
  favicon_url,
  site_name,
  source_type,
  author_name,
  author_handle,
  author_avatar,
  status,
  is_favorite,
  memo,
  collection_id,
  created_at,
  updated_at,
  read_at,
  collection:collections ( id, name, icon, color ),
  bookmark_tags ( tag:tags ( id, name ) )
`;

export function parseUrlFallback(
  rawUrl: string,
  includeWarning = true
): ExtractedMetadata {
  const trimmed = rawUrl.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const parsed = new URL(withProtocol);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

  let sourceType: SourceType = "WEB";
  let siteName = host;
  let authorHandle: string | null = null;
  let title = host;

  if (host === "threads.net" || host === "threads.com" || host.endsWith(".threads.net")) {
    sourceType = "THREADS";
    siteName = "Threads";
    const m = parsed.pathname.match(/\/@([A-Za-z0-9._]+)/);
    if (m) authorHandle = `@${m[1]}`;
    title = authorHandle ? `${authorHandle}의 Threads 포스트` : "Threads 포스트";
  } else if (
    host === "x.com" ||
    host === "twitter.com" ||
    host === "mobile.twitter.com" ||
    host === "mobile.x.com"
  ) {
    sourceType = "X";
    siteName = "X (Twitter)";
    const segs = parsed.pathname.split("/").filter(Boolean);
    if (segs[0] && !["i", "home", "explore", "search"].includes(segs[0])) {
      authorHandle = `@${segs[0]}`;
    }
    title = authorHandle ? `${authorHandle}의 X 포스트` : "X 포스트";
  } else if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    sourceType = "INSTAGRAM";
    siteName = "Instagram";
    title = "Instagram 포스트";
  } else if (host === "youtube.com" || host === "youtu.be" || host === "m.youtube.com") {
    sourceType = "YOUTUBE";
    siteName = "YouTube";
    title = "YouTube 영상";
  }

  return {
    url: parsed.toString(),
    title,
    description: null,
    archivedContent: null,
    thumbnailUrl: null,
    faviconUrl: `${parsed.origin}/favicon.ico`,
    siteName,
    sourceType,
    authorName: null,
    authorHandle,
    authorAvatar: null,
    extractionWarning: includeWarning
      ? "Edge Function(extract-url)이 배포되지 않았거나 응답하지 않아 기본 URL 정보만 불러왔습니다. 제목과 본문을 직접 편집해 저장할 수 있습니다."
      : null,
  };
}

export async function extractUrlMetadata(
  rawUrl: string,
  options?: { timeoutMs?: number }
): Promise<ExtractedMetadata> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("URL을 입력해 주세요.");
  }

  // Validate URL syntax upfront
  const normalizedCheck = parseUrlFallback(trimmed, true);

  try {
    const supabase = getSupabaseClient();
    const invokePromise = supabase.functions.invoke<ExtractedMetadata>(
      "extract-url",
      {
        body: {
          url: normalizedCheck.url,
          ...(options?.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
        },
      }
    );

    const clientTimeoutMs = (options?.timeoutMs ?? 7000) + 3000;
    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), clientTimeoutMs);
    });

    const result = await Promise.race([invokePromise, timeoutPromise]);
    if (result && !result.error && result.data && result.data.url) {
      return result.data;
    }
  } catch {
    // Fall back gracefully to client-side URL parsing
  }

  return normalizedCheck;
}

export async function extractUrlMetadataBatch(
  rawUrls: string[],
  options?: { timeoutMs?: number }
): Promise<ExtractedMetadata[]> {
  if (rawUrls.length === 0) return [];

  const fallbacks = rawUrls.map((raw) => {
    try {
      return parseUrlFallback(raw, true);
    } catch {
      return {
        url: raw.trim(),
        title: raw.trim(),
        description: null,
        archivedContent: null,
        thumbnailUrl: null,
        faviconUrl: null,
        siteName: null,
        sourceType: "WEB" as SourceType,
        authorName: null,
        authorHandle: null,
        authorAvatar: null,
        extractionWarning: "올바르지 않은 URL 형식입니다.",
      };
    }
  });

  try {
    const supabase = getSupabaseClient();
    const timeoutMs = options?.timeoutMs ?? 4000;
    const invokePromise = supabase.functions.invoke<{
      results?: ExtractedMetadata[];
    }>("extract-url", {
      body: {
        urls: fallbacks.map((f) => f.url),
        timeoutMs,
      },
    });

    const clientTimeoutMs = timeoutMs + 5000;
    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), clientTimeoutMs);
    });

    const result = await Promise.race([invokePromise, timeoutPromise]);
    if (
      result &&
      !result.error &&
      Array.isArray(result.data?.results) &&
      result.data.results.length === rawUrls.length
    ) {
      return result.data.results.map((item, idx) =>
        item && item.url ? item : fallbacks[idx]
      );
    }
  } catch {
    // Fall back to client-side URL parsing for this batch
  }

  return fallbacks;
}

export interface ListBookmarksFilters {
  q?: string;
  status?: BookmarkStatus;
  favorite?: boolean;
  sourceType?: SourceType;
  collectionId?: string; // "uncategorized" or uuid
  tag?: string;
  sort?: "newest" | "oldest" | "updated";
}

export async function listBookmarks(filters: ListBookmarksFilters) {
  const supabase = getSupabaseClient();

  let query = supabase.from("bookmarks").select(BOOKMARK_SELECT);

  if (filters.status) {
    query = query.eq("status", filters.status);
  }
  if (filters.favorite) {
    query = query.eq("is_favorite", true);
  }
  if (filters.sourceType) {
    query = query.eq("source_type", filters.sourceType);
  }
  if (filters.collectionId === "uncategorized") {
    query = query.is("collection_id", null);
  } else if (filters.collectionId) {
    query = query.eq("collection_id", filters.collectionId);
  }

  if (filters.sort === "oldest") {
    query = query.order("created_at", { ascending: true });
  } else if (filters.sort === "updated") {
    query = query.order("updated_at", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const [listRes, allCountRes, unreadCountRes, favCountRes, readCountRes] =
    await Promise.all([
      query,
      supabase.from("bookmarks").select("id", { count: "exact", head: true }),
      supabase
        .from("bookmarks")
        .select("id", { count: "exact", head: true })
        .eq("status", "UNREAD"),
      supabase
        .from("bookmarks")
        .select("id", { count: "exact", head: true })
        .eq("is_favorite", true),
      supabase
        .from("bookmarks")
        .select("id", { count: "exact", head: true })
        .eq("status", "READ"),
    ]);

  if (listRes.error) {
    throw new Error(listRes.error.message);
  }

  let items = ((listRes.data ?? []) as unknown as DbBookmarkRow[]).map(mapBookmark);

  if (filters.tag) {
    items = items.filter((b) =>
      b.tags.some((t) => t.tag.name === filters.tag)
    );
  }

  if (filters.q) {
    const q = filters.q.toLowerCase();
    items = items.filter((b) => {
      const haystacks = [
        b.title,
        b.description,
        b.archivedContent,
        b.memo,
        b.authorName,
        b.authorHandle,
        b.siteName,
        b.url,
        ...b.tags.map((t) => t.tag.name),
      ];
      return haystacks.some((h) => h && h.toLowerCase().includes(q));
    });
  }

  return {
    bookmarks: items,
    counts: {
      all: allCountRes.count ?? 0,
      unread: unreadCountRes.count ?? 0,
      favorite: favCountRes.count ?? 0,
      read: readCountRes.count ?? 0,
    },
  };
}

async function syncBookmarkTags(bookmarkId: string, tagNames: string[]) {
  const supabase = getSupabaseClient();
  const cleanNames = Array.from(
    new Set(
      tagNames
        .map((t) => t.trim().replace(/^#/, ""))
        .filter((t) => t.length > 0)
    )
  );

  await supabase.from("bookmark_tags").delete().eq("bookmark_id", bookmarkId);

  if (cleanNames.length === 0) return;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("로그인이 필요합니다.");

  const { error: upsertErr } = await supabase.from("tags").upsert(
    cleanNames.map((name) => ({ user_id: user.id, name })),
    { onConflict: "user_id,name" }
  );
  if (upsertErr) throw new Error(upsertErr.message);

  const { data: tagRows, error: fetchErr } = await supabase
    .from("tags")
    .select("id, name")
    .in("name", cleanNames);

  if (fetchErr) throw new Error(fetchErr.message);

  if (tagRows && tagRows.length > 0) {
    const { error: linkErr } = await supabase.from("bookmark_tags").insert(
      tagRows.map((t) => ({
        bookmark_id: bookmarkId,
        tag_id: t.id,
      }))
    );
    if (linkErr) throw new Error(linkErr.message);
  }
}

export interface CreateBookmarkInput {
  url: string;
  title: string;
  description?: string | null;
  archivedContent?: string | null;
  thumbnailUrl?: string | null;
  faviconUrl?: string | null;
  siteName?: string | null;
  sourceType: SourceType;
  authorName?: string | null;
  authorHandle?: string | null;
  authorAvatar?: string | null;
  memo?: string | null;
  collectionId?: string | null;
  tags?: string[];
  isFavorite?: boolean;
}

export async function createBookmark(
  input: CreateBookmarkInput
): Promise<BookmarkItem> {
  const supabase = getSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("로그인이 필요합니다.");

  const { data: inserted, error } = await supabase
    .from("bookmarks")
    .insert({
      user_id: user.id,
      url: input.url,
      title: input.title.trim(),
      description: input.description ?? null,
      archived_content: input.archivedContent?.trim() || null,
      thumbnail_url: input.thumbnailUrl ?? null,
      favicon_url: input.faviconUrl ?? null,
      site_name: input.siteName ?? null,
      source_type: input.sourceType,
      author_name: input.authorName ?? null,
      author_handle: input.authorHandle ?? null,
      author_avatar: input.authorAvatar ?? null,
      memo: input.memo?.trim() || null,
      is_favorite: Boolean(input.isFavorite),
      collection_id: input.collectionId || null,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    throw new Error(error?.message || "북마크를 저장하지 못했습니다.");
  }

  if (input.tags && input.tags.length > 0) {
    await syncBookmarkTags(inserted.id, input.tags);
  }

  const { data: full, error: fetchErr } = await supabase
    .from("bookmarks")
    .select(BOOKMARK_SELECT)
    .eq("id", inserted.id)
    .single();

  if (fetchErr || !full) {
    throw new Error(fetchErr?.message || "저장된 북마크를 불러오지 못했습니다.");
  }

  return mapBookmark(full as unknown as DbBookmarkRow);
}

export async function updateBookmark(
  id: string,
  patch: Partial<{
    title: string;
    description: string | null;
    archivedContent: string | null;
    thumbnailUrl: string | null;
    memo: string | null;
    status: BookmarkStatus;
    isFavorite: boolean;
    collectionId: string | null;
    tags: string[];
    authorName: string | null;
    authorHandle: string | null;
  }>
): Promise<BookmarkItem> {
  const supabase = getSupabaseClient();
  const updateData: Record<string, unknown> = {};

  if (typeof patch.title === "string" && patch.title.trim()) {
    updateData.title = patch.title.trim();
  }
  if (patch.description !== undefined) {
    updateData.description = patch.description?.trim() || null;
  }
  if (patch.archivedContent !== undefined) {
    updateData.archived_content = patch.archivedContent?.trim() || null;
  }
  if (patch.thumbnailUrl !== undefined) {
    updateData.thumbnail_url = patch.thumbnailUrl || null;
  }
  if (patch.memo !== undefined) {
    updateData.memo = patch.memo?.trim() || null;
  }
  if (patch.authorName !== undefined) {
    updateData.author_name = patch.authorName?.trim() || null;
  }
  if (patch.authorHandle !== undefined) {
    updateData.author_handle = patch.authorHandle?.trim() || null;
  }
  if (patch.status === "UNREAD" || patch.status === "READ") {
    updateData.status = patch.status;
    updateData.read_at = patch.status === "READ" ? new Date().toISOString() : null;
  }
  if (typeof patch.isFavorite === "boolean") {
    updateData.is_favorite = patch.isFavorite;
  }
  if (patch.collectionId !== undefined) {
    updateData.collection_id = patch.collectionId || null;
  }

  if (Object.keys(updateData).length > 0) {
    const { error } = await supabase
      .from("bookmarks")
      .update(updateData)
      .eq("id", id);
    if (error) throw new Error(error.message);
  }

  if (Array.isArray(patch.tags)) {
    await syncBookmarkTags(id, patch.tags);
  }

  const { data: full, error: fetchErr } = await supabase
    .from("bookmarks")
    .select(BOOKMARK_SELECT)
    .eq("id", id)
    .single();

  if (fetchErr || !full) {
    throw new Error(fetchErr?.message || "북마크를 불러오지 못했습니다.");
  }

  return mapBookmark(full as unknown as DbBookmarkRow);
}

export async function deleteBookmark(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("bookmarks").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function listCollections(): Promise<CollectionItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("collections")
    .select("id, name, icon, color, sort_order, bookmarks(count)")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);

  return ((data ?? []) as unknown as DbCollectionRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    sortOrder: row.sort_order,
    _count: {
      bookmarks: row.bookmarks?.[0]?.count ?? 0,
    },
  }));
}

export async function createCollection(
  name: string,
  color: string
): Promise<CollectionItem> {
  const supabase = getSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("로그인이 필요합니다.");

  const { count } = await supabase
    .from("collections")
    .select("id", { count: "exact", head: true });

  const { data, error } = await supabase
    .from("collections")
    .insert({
      user_id: user.id,
      name: name.trim(),
      color,
      sort_order: (count ?? 0) + 1,
    })
    .select("id, name, icon, color, sort_order")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "컬렉션을 생성하지 못했습니다.");
  }

  return {
    id: data.id,
    name: data.name,
    icon: data.icon,
    color: data.color,
    sortOrder: data.sort_order,
    _count: { bookmarks: 0 },
  };
}

export async function deleteCollection(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("collections").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "xmt",
  "slof",
  "igshid",
  "fbclid",
  "gclid",
  "ref",
  "s",
  "t",
]);

export function canonicalizeUrlForDedup(rawUrl: string): string {
  try {
    const trimmed = rawUrl.trim();
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProtocol);

    let host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "threads.net") host = "threads.com";
    if (host === "twitter.com" || host === "mobile.twitter.com" || host === "mobile.x.com") {
      host = "x.com";
    }

    const cleanParams = new URLSearchParams();
    parsed.searchParams.forEach((value, key) => {
      if (!TRACKING_PARAMS.has(key.toLowerCase())) {
        cleanParams.append(key, value);
      }
    });
    cleanParams.sort();

    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    const query = cleanParams.toString();
    return `${host}${pathname}${query ? `?${query}` : ""}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export async function getAuthenticatedUserId(): Promise<string> {
  const supabase = getSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("로그인이 필요합니다.");
  return user.id;
}

export async function ensureTagsMap(
  userId: string,
  tagNames: string[],
  existingMap?: Map<string, string>
): Promise<Map<string, string>> {
  const result = existingMap ?? new Map<string, string>();
  const cleanNames = Array.from(
    new Set(
      tagNames
        .map((t) => t.trim().replace(/^#/, ""))
        .filter((t) => t.length > 0 && !result.has(t))
    )
  );

  if (cleanNames.length === 0) return result;

  const supabase = getSupabaseClient();
  const { error: upsertErr } = await supabase.from("tags").upsert(
    cleanNames.map((name) => ({ user_id: userId, name })),
    { onConflict: "user_id,name" }
  );
  if (upsertErr) throw new Error(upsertErr.message);

  const { data: tagRows, error: fetchErr } = await supabase
    .from("tags")
    .select("id, name")
    .in("name", cleanNames);
  if (fetchErr) throw new Error(fetchErr.message);

  for (const row of tagRows ?? []) {
    result.set(row.name, row.id);
  }
  return result;
}

export async function bulkCreateBookmarks(
  items: CreateBookmarkInput[],
  options: { userId: string; tagIdMap: Map<string, string> }
): Promise<{ id: string; url: string }[]> {
  if (items.length === 0) return [];

  const supabase = getSupabaseClient();
  const rows = items.map((input) => ({
    user_id: options.userId,
    url: input.url,
    title: input.title.trim() || input.url,
    description: input.description ?? null,
    archived_content: input.archivedContent?.trim() || null,
    thumbnail_url: input.thumbnailUrl ?? null,
    favicon_url: input.faviconUrl ?? null,
    site_name: input.siteName ?? null,
    source_type: input.sourceType,
    author_name: input.authorName ?? null,
    author_handle: input.authorHandle ?? null,
    author_avatar: input.authorAvatar ?? null,
    memo: input.memo?.trim() || null,
    is_favorite: Boolean(input.isFavorite),
    collection_id: input.collectionId || null,
  }));

  const { data: inserted, error } = await supabase
    .from("bookmarks")
    .insert(rows)
    .select("id, url");

  if (error || !inserted) {
    throw new Error(error?.message || "북마크 일괄 저장에 실패했습니다.");
  }

  // Gather any tags not yet cached in tagIdMap
  const allTagNames: string[] = [];
  for (const item of items) {
    if (item.tags && item.tags.length > 0) {
      allTagNames.push(...item.tags);
    }
  }
  if (allTagNames.length > 0) {
    await ensureTagsMap(options.userId, allTagNames, options.tagIdMap);
  }

  // Bulk link bookmark_tags in a single query
  const tagLinks: { bookmark_id: string; tag_id: string }[] = [];
  const seenPairs = new Set<string>();
  inserted.forEach((row, idx) => {
    const itemTags = items[idx]?.tags;
    if (!itemTags || itemTags.length === 0) return;
    for (const rawTag of itemTags) {
      const clean = rawTag.trim().replace(/^#/, "");
      const tagId = options.tagIdMap.get(clean);
      if (tagId) {
        const pairKey = `${row.id}:${tagId}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          tagLinks.push({ bookmark_id: row.id, tag_id: tagId });
        }
      }
    }
  });

  if (tagLinks.length > 0) {
    const { error: linkErr } = await supabase
      .from("bookmark_tags")
      .upsert(tagLinks, { onConflict: "bookmark_id,tag_id", ignoreDuplicates: true });
    if (linkErr) throw new Error(linkErr.message);
  }

  return inserted;
}

export async function refreshBookmarkMetadata(
  id: string,
  patch: {
    title: string;
    description?: string | null;
    archivedContent?: string | null;
    authorName?: string | null;
    authorHandle?: string | null;
    thumbnailUrl?: string | null;
  }
): Promise<void> {
  const supabase = getSupabaseClient();
  const updateData: Record<string, unknown> = {};

  if (patch.title.trim()) {
    updateData.title = patch.title.trim();
  }
  if (patch.description !== undefined) {
    updateData.description = patch.description?.trim() || null;
  }
  if (patch.archivedContent !== undefined) {
    updateData.archived_content = patch.archivedContent?.trim() || null;
  }
  if (patch.authorName !== undefined) {
    updateData.author_name = patch.authorName?.trim() || null;
  }
  if (patch.authorHandle !== undefined) {
    updateData.author_handle = patch.authorHandle?.trim() || null;
  }
  if (patch.thumbnailUrl !== undefined && patch.thumbnailUrl) {
    updateData.thumbnail_url = patch.thumbnailUrl;
  }

  if (Object.keys(updateData).length === 0) return;

  const { error } = await supabase
    .from("bookmarks")
    .update(updateData)
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function listExistingBookmarkUrlMap(): Promise<Map<string, string>> {
  const supabase = getSupabaseClient();
  const map = new Map<string, string>();
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("bookmarks")
      .select("id, url")
      .range(from, from + pageSize - 1);

    if (error) throw new Error(error.message);

    const rows = data ?? [];
    for (const row of rows) {
      map.set(canonicalizeUrlForDedup(row.url), row.id);
    }

    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return map;
}

export async function listTags(): Promise<TagItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("tags")
    .select("id, name, bookmark_tags(count)")
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);

  return ((data ?? []) as unknown as DbTagRow[])
    .map((row) => ({
      id: row.id,
      name: row.name,
      _count: {
        bookmarks: row.bookmark_tags?.[0]?.count ?? 0,
      },
    }))
    .filter((t) => (t._count?.bookmarks ?? 0) > 0)
    .sort((a, b) => (b._count?.bookmarks ?? 0) - (a._count?.bookmarks ?? 0));
}
