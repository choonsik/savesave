"use client";

import { useState } from "react";
import {
  Bookmark,
  Clock,
  Star,
  CheckCircle2,
  FolderPlus,
  Hash,
  Trash2,
  Inbox,
  X,
  LogOut,
  LogIn,
  KeyRound,
} from "lucide-react";
import type { CollectionItem, TagItem } from "@/lib/types";

export type NavFilter =
  | { type: "all" }
  | { type: "unread" }
  | { type: "favorite" }
  | { type: "read" }
  | { type: "collection"; id: string }
  | { type: "uncategorized" }
  | { type: "tag"; name: string };

interface SidebarProps {
  activeNav: NavFilter;
  onSelectNav: (nav: NavFilter) => void;
  counts: {
    all: number;
    unread: number;
    favorite: number;
    read: number;
  };
  collections: CollectionItem[];
  tags: TagItem[];
  onCreateCollection: (name: string, color: string) => Promise<void>;
  onDeleteCollection: (id: string) => Promise<void>;
  userEmail?: string | null;
  readOnly?: boolean;
  onSignIn?: () => void;
  onOpenChangePassword?: () => void;
  onSignOut?: () => Promise<void>;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const COLLECTION_COLORS = [
  "#2563EB",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#DC2626",
  "#0891B2",
  "#4B5563",
];

export function Sidebar({
  activeNav,
  onSelectNav,
  counts,
  collections,
  tags,
  onCreateCollection,
  onDeleteCollection,
  userEmail,
  readOnly = false,
  onSignIn,
  onOpenChangePassword,
  onSignOut,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(COLLECTION_COLORS[0]);
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreateCollection(newName.trim(), newColor);
      setNewName("");
      setCreating(false);
    } finally {
      setSubmitting(false);
    }
  };

  const selectAndClose = (nav: NavFilter) => {
    onSelectNav(nav);
    onCloseMobile?.();
  };

  const navItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors ${
      isActive
        ? "bg-blue-50 text-blue-700 font-semibold"
        : "text-slate-700 hover:bg-slate-100/80 font-medium"
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#E4E7EC]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-[#E4E7EC]">
        <button
          type="button"
          onClick={() => selectAndClose({ type: "all" })}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111827] text-white">
            <Bookmark className="h-4 w-4 fill-current" />
          </span>
          <div>
            <div className="text-[15px] font-bold tracking-tight text-[#111827] leading-tight">
              SaveSave
            </div>
            <div className="text-[11px] text-slate-500">
              SNS · URL 아카이브
            </div>
          </div>
        </button>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="메뉴 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable nav sections */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Library Views */}
        <div>
          <div className="px-2.5 mb-1.5 text-xs font-semibold text-slate-400">
            라이브러리
          </div>
          <nav className="space-y-0.5">
            <button
              type="button"
              onClick={() => selectAndClose({ type: "all" })}
              className={navItemClass(activeNav.type === "all")}
            >
              <span className="flex items-center gap-2.5">
                <Inbox className="h-4 w-4 shrink-0" />
                전체 보관함
              </span>
              <span className="text-xs tabular-nums text-slate-400">
                {counts.all}
              </span>
            </button>
            <button
              type="button"
              onClick={() => selectAndClose({ type: "unread" })}
              className={navItemClass(activeNav.type === "unread")}
            >
              <span className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0" />
                나중에 보기
              </span>
              <span className="text-xs tabular-nums text-slate-400">
                {counts.unread}
              </span>
            </button>
            <button
              type="button"
              onClick={() => selectAndClose({ type: "favorite" })}
              className={navItemClass(activeNav.type === "favorite")}
            >
              <span className="flex items-center gap-2.5">
                <Star className="h-4 w-4 shrink-0" />
                즐겨찾기
              </span>
              <span className="text-xs tabular-nums text-slate-400">
                {counts.favorite}
              </span>
            </button>
            <button
              type="button"
              onClick={() => selectAndClose({ type: "read" })}
              className={navItemClass(activeNav.type === "read")}
            >
              <span className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                읽음 완료
              </span>
              <span className="text-xs tabular-nums text-slate-400">
                {counts.read}
              </span>
            </button>
          </nav>
        </div>

        {/* Collections */}
        <div>
          <div className="flex items-center justify-between px-2.5 mb-1.5">
            <span className="text-xs font-semibold text-slate-400">컬렉션</span>
            {!readOnly && (
              <button
                type="button"
                onClick={() => setCreating((v) => !v)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                title="새 컬렉션 만들기"
                aria-label="새 컬렉션 만들기"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {!readOnly && creating && (
            <form
              onSubmit={handleCreate}
              className="mb-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2"
            >
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="컬렉션 이름 (예: 디자인)"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                autoFocus
              />
              <div className="flex items-center gap-1.5">
                {COLLECTION_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setNewColor(color)}
                    className={`h-4 w-4 rounded-full transition-transform ${
                      newColor === color ? "ring-2 ring-offset-1 ring-slate-900 scale-110" : ""
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`색상 ${color}`}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setNewName("");
                  }}
                  className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-200/70"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={!newName.trim() || submitting}
                  className="rounded-md bg-[#2563EB] px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  추가
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {collections.map((col) => {
              const isActive =
                activeNav.type === "collection" && activeNav.id === col.id;
              return (
                <div
                  key={col.id}
                  className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors ${
                    isActive
                      ? "bg-blue-50 text-blue-700 font-semibold"
                      : "text-slate-700 hover:bg-slate-100/80 font-medium"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      selectAndClose({ type: "collection", id: col.id })
                    }
                    className="flex flex-1 items-center gap-2.5 truncate text-left"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: col.color }}
                    />
                    <span className="truncate">{col.name}</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <span className="text-xs tabular-nums text-slate-400">
                      {col._count?.bookmarks ?? 0}
                    </span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCollection(col.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-slate-400 hover:text-red-600 transition-opacity"
                        title="컬렉션 삭제"
                        aria-label={`${col.name} 삭제`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => selectAndClose({ type: "uncategorized" })}
              className={navItemClass(activeNav.type === "uncategorized")}
            >
              <span className="flex items-center gap-2.5 text-slate-500">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-dashed border-slate-400" />
                미분류
              </span>
            </button>
          </div>
        </div>

        {/* Tags */}
        <div>
          <div className="px-2.5 mb-2 text-xs font-semibold text-slate-400">
            태그
          </div>
          {tags.length === 0 ? (
            <p className="px-2.5 text-xs text-slate-400">
              아직 등록된 태그가 없습니다.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 px-2">
              {tags.map((tag) => {
                const isActive =
                  activeNav.type === "tag" && activeNav.name === tag.name;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() =>
                      selectAndClose({ type: "tag", name: tag.name })
                    }
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors ${
                      isActive
                        ? "bg-blue-600 text-white font-medium"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                    }`}
                  >
                    <Hash className="h-3 w-3 opacity-60" />
                    <span>{tag.name}</span>
                    <span
                      className={`text-[10px] tabular-nums ${
                        isActive ? "text-blue-100" : "text-slate-400"
                      }`}
                    >
                      {tag._count?.bookmarks ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer: User account, Change password & Sign out (or Public Archive & Sign in) */}
      <div className="border-t border-[#E4E7EC] px-3.5 py-3 space-y-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-slate-700">
            {readOnly ? "choonsik@gmail.com" : userEmail || "Supabase 연동"}
          </div>
          <div className="text-[10px] text-slate-400">
            {readOnly ? "공개 아카이브 · 읽기 전용" : "/ 단축키로 빠른 검색"}
          </div>
        </div>
        {readOnly ? (
          onSignIn && (
            <button
              type="button"
              onClick={() => {
                onSignIn();
                onCloseMobile?.();
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#111827] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 transition-colors"
            >
              <LogIn className="h-3 w-3" />
              로그인
            </button>
          )
        ) : (
          <div className="flex items-center gap-1.5">
            {onOpenChangePassword && (
              <button
                type="button"
                onClick={() => {
                  onOpenChangePassword();
                  onCloseMobile?.();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                title="비밀번호 변경"
              >
                <KeyRound className="h-3 w-3" />
                암호 변경
              </button>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                title="로그아웃"
              >
                <LogOut className="h-3 w-3" />
                로그아웃
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile overlay sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
