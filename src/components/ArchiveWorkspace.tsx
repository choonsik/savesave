"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  createCollection as apiCreateCollection,
  deleteBookmark as apiDeleteBookmark,
  deleteCollection as apiDeleteCollection,
  listBookmarks,
  listCollections,
  listTags,
  updateBookmark as apiUpdateBookmark,
} from "@/lib/api";
import {
  Search,
  LayoutGrid,
  List,
  Menu,
  X,
  Bookmark as BookmarkIcon,
  SlidersHorizontal,
  Upload,
  LogIn,
} from "lucide-react";
import type {
  BookmarkItem,
  CollectionItem,
  TagItem,
  SourceType,
} from "@/lib/types";
import { Sidebar, type NavFilter } from "./Sidebar";
import { QuickSaveBar } from "./QuickSaveBar";
import { BookmarkCard } from "./BookmarkCard";
import { BookmarkDetailDrawer } from "./BookmarkDetailDrawer";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { BulkImportModal } from "./BulkImportModal";

const SOURCE_FILTERS: { value: "ALL" | SourceType; label: string }[] = [
  { value: "ALL", label: "모든 출처" },
  { value: "THREADS", label: "Threads" },
  { value: "X", label: "X" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "YOUTUBE", label: "YouTube" },
  { value: "WEB", label: "웹" },
];

export function ArchiveWorkspace() {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [tags, setTags] = useState<TagItem[]>([]);
  const [counts, setCounts] = useState({
    all: 0,
    unread: 0,
    favorite: 0,
    read: 0,
  });

  const [activeNav, setActiveNav] = useState<NavFilter>({ type: "all" });
  const [sourceFilter, setSourceFilter] = useState<"ALL" | SourceType>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest" | "updated">("newest");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [selectedBookmark, setSelectedBookmark] =
    useState<BookmarkItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // "/" keyboard shortcut to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (e.key === "/" && !isInputFocused) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      router.replace("/login");
      return;
    }

    const supabase = getSupabaseClient();
    supabase.auth.getUser().then(({ data }) => {
      setIsLoggedIn(Boolean(data.user));
      setUserEmail(data.user?.email ?? null);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsLoggedIn(Boolean(session?.user));
      setUserEmail(session?.user?.email ?? null);
      setSelectedBookmark(null);
      setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, [router]);

  const handleSignOut = async () => {
    try {
      const supabase = getSupabaseClient();
      await supabase.auth.signOut();
      showToast("로그아웃했습니다.");
    } catch {
      showToast("로그아웃 중 오류가 발생했습니다.");
    }
  };

  const fetchMeta = useCallback(async () => {
    if (!authReady) return;
    try {
      const [cols, tagList] = await Promise.all([listCollections(), listTags()]);
      setCollections(cols);
      setTags(tagList);
    } catch (err) {
      console.error(err);
    }
  }, [authReady]);

  const fetchBookmarks = useCallback(async () => {
    if (!authReady) return;
    try {
      const data = await listBookmarks({
        q: debouncedQuery || undefined,
        sourceType: sourceFilter !== "ALL" ? sourceFilter : undefined,
        sort,
        status:
          activeNav.type === "unread"
            ? "UNREAD"
            : activeNav.type === "read"
              ? "READ"
              : undefined,
        favorite: activeNav.type === "favorite" ? true : undefined,
        collectionId:
          activeNav.type === "collection"
            ? activeNav.id
            : activeNav.type === "uncategorized"
              ? "uncategorized"
              : undefined,
        tag: activeNav.type === "tag" ? activeNav.name : undefined,
      });
      setBookmarks(data.bookmarks);
      setCounts(data.counts);
    } catch (err) {
      console.error(err);
      showToast("목록을 불러오는 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, [authReady, activeNav, debouncedQuery, sourceFilter, sort, showToast]);

  const refreshAll = useCallback(async () => {
    await Promise.all([fetchBookmarks(), fetchMeta()]);
  }, [fetchBookmarks, fetchMeta]);

  useEffect(() => {
    void userEmail;
    fetchMeta();
  }, [fetchMeta, userEmail]);

  useEffect(() => {
    void userEmail;
    fetchBookmarks();
  }, [fetchBookmarks, userEmail]);

  const handleUpdateBookmark = async (
    id: string,
    patch: Partial<{
      title: string;
      archivedContent: string | null;
      thumbnailUrl: string | null;
      memo: string | null;
      status: "UNREAD" | "READ";
      isFavorite: boolean;
      collectionId: string | null;
      tags: string[];
      authorHandle: string | null;
    }>
  ): Promise<BookmarkItem | null> => {
    if (!isLoggedIn) return null;
    try {
      const updated = await apiUpdateBookmark(id, patch);
      setSelectedBookmark((prev) => (prev?.id === id ? updated : prev));
      await refreshAll();
      return updated;
    } catch {
      showToast("업데이트에 실패했습니다.");
      return null;
    }
  };

  const handleToggleFavorite = async (bookmark: BookmarkItem) => {
    if (!isLoggedIn) return;
    await handleUpdateBookmark(bookmark.id, {
      isFavorite: !bookmark.isFavorite,
    });
  };

  const handleToggleStatus = async (bookmark: BookmarkItem) => {
    if (!isLoggedIn) return;
    const nextStatus = bookmark.status === "READ" ? "UNREAD" : "READ";
    await handleUpdateBookmark(bookmark.id, { status: nextStatus });
    showToast(
      nextStatus === "READ" ? "읽음 완료로 표시했습니다." : "나중에 보기로 되돌렸습니다."
    );
  };

  const handleDeleteBookmark = async (id: string) => {
    if (!isLoggedIn) return;
    try {
      await apiDeleteBookmark(id);
      setSelectedBookmark(null);
      await refreshAll();
      showToast("항목을 삭제했습니다.");
    } catch {
      showToast("삭제에 실패했습니다.");
    }
  };

  const handleCreateCollection = async (name: string, color: string) => {
    if (!isLoggedIn) return;
    try {
      await apiCreateCollection(name, color);
      await fetchMeta();
      showToast(`'${name}' 컬렉션을 만들었습니다.`);
    } catch {
      showToast("컬렉션을 만들지 못했습니다.");
    }
  };

  const handleDeleteCollection = async (id: string) => {
    if (!isLoggedIn) return;
    try {
      await apiDeleteCollection(id);
      if (activeNav.type === "collection" && activeNav.id === id) {
        setActiveNav({ type: "all" });
      }
      await refreshAll();
      showToast("컬렉션을 삭제했습니다.");
    } catch {
      showToast("컬렉션을 삭제하지 못했습니다.");
    }
  };

  const getHeaderTitle = () => {
    switch (activeNav.type) {
      case "all":
        return "전체 보관함";
      case "unread":
        return "나중에 보기";
      case "favorite":
        return "즐겨찾기";
      case "read":
        return "읽음 완료";
      case "uncategorized":
        return "미분류";
      case "tag":
        return `#${activeNav.name}`;
      case "collection": {
        const found = collections.find((c) => c.id === activeNav.id);
        return found ? found.name : "컬렉션";
      }
    }
  };

  const defaultCollectionId =
    activeNav.type === "collection" ? activeNav.id : null;

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-xs text-slate-500">
        세션을 확인하는 중입니다...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F7F8FA]">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        counts={counts}
        collections={collections}
        tags={tags}
        onCreateCollection={handleCreateCollection}
        onDeleteCollection={handleDeleteCollection}
        userEmail={userEmail}
        readOnly={!isLoggedIn}
        onSignIn={() => router.push("/login")}
        onOpenChangePassword={isLoggedIn ? () => setChangePwOpen(true) : undefined}
        onSignOut={isLoggedIn ? handleSignOut : undefined}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 border-b border-[#E4E7EC] bg-[#F7F8FA]/90 backdrop-blur-md">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 space-y-4">
            {/* Row 1: Title + Search */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                  aria-label="메뉴 열기"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#111827] truncate">
                  {getHeaderTitle()}
                </h1>
                <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                  {bookmarks.length}
                </span>
                {!isLoggedIn && (
                  <span className="hidden sm:inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 border border-blue-200/70">
                    공개 아카이브
                  </span>
                )}
              </div>

              {/* Search input + Bulk Import or Login button */}
              <div className="flex items-center gap-2 w-full max-w-md justify-end">
                <div className="relative flex-1 max-w-xs sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="제목, 본문, 메모, @작성자 검색..."
                    className="w-full rounded-lg border border-[#E4E7EC] bg-white pl-9 pr-8 py-2 text-xs sm:text-sm text-[#111827] placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                      aria-label="검색어 지우기"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {isLoggedIn ? (
                  <button
                    type="button"
                    onClick={() => setBulkImportOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
                    title="여러 URL 또는 Threads JSON 일괄 가져오기"
                  >
                    <Upload className="h-3.5 w-3.5 text-slate-500" />
                    <span className="hidden sm:inline">일괄 가져오기</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => router.push("/login")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors shrink-0"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>로그인</span>
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Quick Save URL Bar (logged-in only) */}
            {isLoggedIn && (
              <QuickSaveBar
                collections={collections}
                defaultCollectionId={defaultCollectionId}
                onSaved={refreshAll}
                onNotify={showToast}
              />
            )}

            {/* Row 3: Source Filters, Sort, View Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {SOURCE_FILTERS.map((sf) => {
                  const active = sourceFilter === sf.value;
                  return (
                    <button
                      key={sf.value}
                      type="button"
                      onClick={() => setSourceFilter(sf.value)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? "bg-[#111827] text-white"
                          : "bg-white border border-[#E4E7EC] text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {sf.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={sort}
                    onChange={(e) =>
                      setSort(e.target.value as "newest" | "oldest" | "updated")
                    }
                    className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
                    aria-label="정렬 기준"
                  >
                    <option value="newest">최신 저장순</option>
                    <option value="oldest">오래된순</option>
                    <option value="updated">최근 수정순</option>
                  </select>
                </div>

                <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={`rounded-md p-1.5 transition-colors ${
                      viewMode === "grid"
                        ? "bg-slate-100 text-[#111827]"
                        : "text-slate-400 hover:text-slate-600"
                    }`}
                    title="카드 보기"
                    aria-label="카드 보기"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={`rounded-md p-1.5 transition-colors ${
                      viewMode === "list"
                        ? "bg-slate-100 text-[#111827]"
                        : "text-slate-400 hover:text-slate-600"
                    }`}
                    title="리스트 보기"
                    aria-label="리스트 보기"
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Bookmark Feed */}
        <section className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-52 rounded-xl border border-[#E4E7EC] bg-white p-4 animate-pulse space-y-3"
                >
                  <div className="h-4 w-24 rounded bg-slate-200" />
                  <div className="h-5 w-4/5 rounded bg-slate-200" />
                  <div className="h-16 w-full rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : bookmarks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 mb-3">
                <BookmarkIcon className="h-6 w-6" />
              </div>
              <h2 className="text-sm font-semibold text-slate-800">
                표시할 아카이브 항목이 없습니다
              </h2>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                {debouncedQuery || sourceFilter !== "ALL"
                  ? "검색어 또는 필터 조건을 변경해 보세요."
                  : isLoggedIn
                    ? "상단 입력창에 Threads, X 또는 웹 URL을 붙여넣어 첫 링크를 저장해 보세요."
                    : "현재 조건에 해당하는 공개 아카이브 항목이 없습니다."}
              </p>
              {(debouncedQuery || sourceFilter !== "ALL") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSourceFilter("ALL");
                  }}
                  className="mt-4 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  필터 초기화
                </button>
              )}
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
              {bookmarks.map((bookmark) => (
                <BookmarkCard
                  key={bookmark.id}
                  bookmark={bookmark}
                  viewMode="grid"
                  isSelected={selectedBookmark?.id === bookmark.id}
                  readOnly={!isLoggedIn}
                  onSelect={setSelectedBookmark}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleStatus={handleToggleStatus}
                  onClickTag={(tagName) =>
                    setActiveNav({ type: "tag", name: tagName })
                  }
                />
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {bookmarks.map((bookmark) => (
                <BookmarkCard
                  key={bookmark.id}
                  bookmark={bookmark}
                  viewMode="list"
                  isSelected={selectedBookmark?.id === bookmark.id}
                  readOnly={!isLoggedIn}
                  onSelect={setSelectedBookmark}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleStatus={handleToggleStatus}
                  onClickTag={(tagName) =>
                    setActiveNav({ type: "tag", name: tagName })
                  }
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Right Slide-Over Detail Drawer */}
      <BookmarkDetailDrawer
        bookmark={selectedBookmark}
        collections={collections}
        readOnly={!isLoggedIn}
        onClose={() => setSelectedBookmark(null)}
        onUpdate={handleUpdateBookmark}
        onDelete={handleDeleteBookmark}
        onNotify={showToast}
      />

      {/* Bulk Import Modal */}
      {isLoggedIn && (
        <BulkImportModal
          open={bulkImportOpen}
          collections={collections}
          defaultCollectionId={defaultCollectionId}
          onClose={() => setBulkImportOpen(false)}
          onCompleted={refreshAll}
        />
      )}

      {/* Change Password Modal */}
      {isLoggedIn && (
        <ChangePasswordModal
          open={changePwOpen}
          onClose={() => setChangePwOpen(false)}
          onSuccess={() => showToast("비밀번호를 변경했습니다.")}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#111827] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
