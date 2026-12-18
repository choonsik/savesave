"use client";

import { useState, useEffect } from "react";
import {
  X,
  ExternalLink,
  Copy,
  Check,
  Star,
  CheckCircle2,
  Circle,
  Trash2,
  Folder,
  Tag,
  StickyNote,
  FileText,
  Pencil,
  Save,
  RefreshCw,
} from "lucide-react";
import type { BookmarkItem, CollectionItem } from "@/lib/types";
import { extractUrlMetadata } from "@/lib/api";
import { SourceBadge } from "./SourceBadge";

interface BookmarkDetailDrawerProps {
  bookmark: BookmarkItem | null;
  collections: CollectionItem[];
  readOnly?: boolean;
  onClose: () => void;
  onUpdate: (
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
  ) => Promise<BookmarkItem | null>;
  onDelete: (id: string) => Promise<void>;
  onNotify: (message: string) => void;
}

export function BookmarkDetailDrawer({
  bookmark,
  collections,
  readOnly = false,
  onClose,
  onUpdate,
  onDelete,
  onNotify,
}: BookmarkDetailDrawerProps) {
  const [title, setTitle] = useState("");
  const [archivedContent, setArchivedContent] = useState("");
  const [memo, setMemo] = useState("");
  const [collectionId, setCollectionId] = useState<string>("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [editingContent, setEditingContent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [refreshingMeta, setRefreshingMeta] = useState(false);

  useEffect(() => {
    if (bookmark) {
      setTitle(bookmark.title);
      setArchivedContent(bookmark.archivedContent || "");
      setMemo(bookmark.memo || "");
      setCollectionId(bookmark.collectionId || "");
      setTags(bookmark.tags.map((t) => t.tag.name));
      setTagInput("");
      setEditingContent(false);
      setConfirmDelete(false);
      setImgFailed(false);
    }
  }, [bookmark]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (bookmark) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [bookmark, onClose]);

  if (!bookmark) return null;

  const isRead = bookmark.status === "READ";

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(bookmark.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify("URL 복사에 실패했습니다.");
    }
  };

  const handleSaveDetails = async () => {
    setSaving(true);
    try {
      await onUpdate(bookmark.id, {
        title: title.trim() || bookmark.title,
        archivedContent: archivedContent.trim() || null,
        memo: memo.trim() || null,
      });
      setEditingContent(false);
      onNotify("변경 사항을 저장했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleCollectionChange = async (nextId: string) => {
    setCollectionId(nextId);
    await onUpdate(bookmark.id, { collectionId: nextId || null });
  };

  const handleAddTag = async (raw: string) => {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean || tags.includes(clean)) {
      setTagInput("");
      return;
    }
    const nextTags = [...tags, clean];
    setTags(nextTags);
    setTagInput("");
    await onUpdate(bookmark.id, { tags: nextTags });
  };

  const handleRemoveTag = async (name: string) => {
    const nextTags = tags.filter((t) => t !== name);
    setTags(nextTags);
    await onUpdate(bookmark.id, { tags: nextTags });
  };

  const handleRefreshMetadata = async () => {
    if (refreshingMeta) return;
    setRefreshingMeta(true);
    try {
      const meta = await extractUrlMetadata(bookmark.url);
      await onUpdate(bookmark.id, {
        thumbnailUrl: meta.thumbnailUrl,
        ...(meta.archivedContent ? { archivedContent: meta.archivedContent } : {}),
        ...(meta.authorHandle ? { authorHandle: meta.authorHandle } : {}),
      });
      setImgFailed(false);
      onNotify("이미지와 본문을 새로고침해 영구 저장했습니다.");
    } catch {
      onNotify("원본에서 이미지를 다시 불러오지 못했습니다.");
    } finally {
      setRefreshingMeta(false);
    }
  };

  const hasUnsavedText =
    title !== bookmark.title ||
    archivedContent !== (bookmark.archivedContent || "") ||
    memo !== (bookmark.memo || "");

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/20 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white border-l border-[#E4E7EC] shadow-2xl">
        {/* Top action bar */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E4E7EC] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <SourceBadge sourceType={bookmark.sourceType} size="md" />
            {bookmark.authorHandle && (
              <span className="text-xs font-medium text-slate-600">
                {bookmark.authorName ? `${bookmark.authorName} · ` : ""}
                {bookmark.authorHandle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {!readOnly ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate(bookmark.id, { isFavorite: !bookmark.isFavorite })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    bookmark.isFavorite
                      ? "bg-amber-50 text-amber-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      bookmark.isFavorite ? "fill-amber-500 text-amber-500" : ""
                    }`}
                  />
                  즐겨찾기
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdate(bookmark.id, {
                      status: isRead ? "UNREAD" : "READ",
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isRead
                      ? "bg-emerald-50 text-emerald-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {isRead ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-3.5 w-3.5" />
                  )}
                  {isRead ? "읽음 완료" : "읽음 표시"}
                </button>
              </>
            ) : (
              bookmark.isFavorite && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700">
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                  즐겨찾기
                </span>
              )
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="상세 패널 닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Title & URL */}
          <div className="space-y-3">
            {editingContent ? (
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold text-[#111827] focus:border-blue-500 focus:outline-none"
              />
            ) : (
              <h2 className="text-lg font-bold leading-snug text-[#111827]">
                {title}
              </h2>
            )}

            <div className="flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] px-3 py-2">
              <a
                href={bookmark.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 truncate text-xs text-blue-600 hover:underline"
              >
                {bookmark.url}
              </a>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200/70"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    복사
                  </>
                )}
              </button>
              <a
                href={bookmark.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
              >
                열기
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          {/* Thumbnail */}
          {bookmark.thumbnailUrl && !imgFailed && (
            <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-slate-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bookmark.thumbnailUrl}
                alt=""
                className="max-h-64 w-full object-cover"
                onError={() => setImgFailed(true)}
              />
            </div>
          )}

          {bookmark.thumbnailUrl && imgFailed && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
              <span>외부 이미지 링크가 만료되어 표시할 수 없습니다.</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleRefreshMetadata}
                  disabled={refreshingMeta}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-amber-300 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100/70 disabled:opacity-50 shrink-0"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${refreshingMeta ? "animate-spin" : ""}`}
                  />
                  {refreshingMeta ? "복구 중..." : "이미지 복구"}
                </button>
              )}
            </div>
          )}

          {/* Archived content reader / editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <FileText className="h-3.5 w-3.5 text-slate-400" />
                아카이빙된 본문
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setEditingContent((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <Pencil className="h-3 w-3" />
                  {editingContent ? "읽기 모드" : "제목·본문 편집"}
                </button>
              )}
            </div>

            {!readOnly && editingContent ? (
              <textarea
                value={archivedContent}
                onChange={(e) => setArchivedContent(e.target.value)}
                rows={7}
                placeholder="SNS 게시글 전문이나 핵심 발췌를 붙여넣어 영구 보관하세요."
                className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none resize-y"
              />
            ) : archivedContent ? (
              <div className="rounded-xl border border-[#E4E7EC] bg-[#FAFBFD] p-4 text-sm leading-7 text-slate-700 whitespace-pre-line">
                {archivedContent}
              </div>
            ) : readOnly ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-5 text-center text-xs text-slate-400">
                아카이빙된 본문이 없습니다.
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingContent(true)}
                className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center text-xs text-slate-500 hover:border-blue-400 hover:text-blue-600 transition-colors"
              >
                아카이빙된 본문이 없습니다. 클릭해서 SNS 글이나 핵심 내용을 붙여넣어 보관하세요.
              </button>
            )}
          </div>

          {/* Personal Memo */}
          {readOnly ? (
            memo && (
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <StickyNote className="h-3.5 w-3.5 text-amber-500" />
                  메모
                </div>
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                  {memo}
                </div>
              </div>
            )
          ) : (
            <div className="space-y-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <StickyNote className="h-3.5 w-3.5 text-amber-500" />내 메모
              </label>
              <textarea
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                rows={4}
                placeholder="이 링크에서 얻은 인사이트, 나중에 적용할 아이디어 등을 자유롭게 기록하세요."
                className="w-full rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:outline-none resize-y"
              />
            </div>
          )}

          {!readOnly && hasUnsavedText && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveDetails}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? "저장 중..." : "내용·메모 저장"}
              </button>
            </div>
          )}

          {/* Collection & Tags */}
          <div className="space-y-4 border-t border-[#E4E7EC] pt-5">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <Folder className="h-3.5 w-3.5 text-slate-400" />
                컬렉션
              </label>
              {readOnly ? (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                  {bookmark.collection ? (
                    <>
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: bookmark.collection.color }}
                      />
                      {bookmark.collection.name}
                    </>
                  ) : (
                    <span className="text-slate-400">미분류</span>
                  )}
                </div>
              ) : (
                <select
                  value={collectionId}
                  onChange={(e) => handleCollectionChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">미분류</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <Tag className="h-3.5 w-3.5 text-slate-400" />
                태그
              </label>
              {readOnly ? (
                tags.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">등록된 태그가 없습니다.</p>
                )
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 focus-within:border-blue-500">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(t)}
                        className="hover:text-blue-900"
                        aria-label={`${t} 태그 삭제`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        handleAddTag(tagInput);
                      }
                    }}
                    placeholder="태그 입력 후 Enter..."
                    className="flex-1 min-w-[110px] bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Metadata footer */}
          <div className="border-t border-[#E4E7EC] pt-4 text-xs text-slate-400 space-y-1">
            <div>
              저장일: {new Date(bookmark.createdAt).toLocaleString("ko-KR")}
            </div>
            {bookmark.readAt && (
              <div>
                읽은 시간: {new Date(bookmark.readAt).toLocaleString("ko-KR")}
              </div>
            )}
          </div>
        </div>

        {/* Bottom danger zone */}
        {!readOnly && (
          <div className="flex items-center justify-between border-t border-[#E4E7EC] bg-[#FAFBFD] px-5 py-3">
            {confirmDelete ? (
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-medium text-red-600">
                  이 아카이브 항목을 정말 삭제할까요?
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200/70"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(bookmark.id)}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    삭제 확인
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                항목 삭제
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
