"use client";

import { useState, useRef } from "react";
import {
  Link2,
  Loader2,
  Plus,
  X,
  AlertCircle,
  Folder,
  Tag,
  StickyNote,
  FileText,
} from "lucide-react";
import type { CollectionItem, ExtractedMetadata } from "@/lib/types";
import { createBookmark, extractUrlMetadata } from "@/lib/api";
import { SourceBadge } from "./SourceBadge";

interface QuickSaveBarProps {
  collections: CollectionItem[];
  defaultCollectionId?: string | null;
  onSaved: () => Promise<void>;
  onNotify: (message: string) => void;
}

export function QuickSaveBar({
  collections,
  defaultCollectionId = null,
  onSaved,
  onNotify,
}: QuickSaveBarProps) {
  const [urlInput, setUrlInput] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ExtractedMetadata | null>(null);

  // Editable draft fields once extracted
  const [title, setTitle] = useState("");
  const [archivedContent, setArchivedContent] = useState("");
  const [authorHandle, setAuthorHandle] = useState("");
  const [collectionId, setCollectionId] = useState<string>(
    defaultCollectionId || ""
  );
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [memo, setMemo] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);

  const resetDraft = () => {
    setUrlInput("");
    setPreview(null);
    setTitle("");
    setArchivedContent("");
    setAuthorHandle("");
    setCollectionId(defaultCollectionId || "");
    setTagInput("");
    setTags([]);
    setMemo("");
    setError(null);
  };

  const handleExtract = async (rawUrl?: string) => {
    const targetUrl = (rawUrl ?? urlInput).trim();
    if (!targetUrl || extracting) return;

    setError(null);
    setExtracting(true);
    try {
      const meta = await extractUrlMetadata(targetUrl);
      setPreview(meta);
      setTitle(meta.title || "");
      setArchivedContent(meta.archivedContent || meta.description || "");
      setAuthorHandle(meta.authorHandle || "");
      setCollectionId(defaultCollectionId || "");
      if (meta.sourceType === "THREADS") {
        setTags(["Threads"]);
      } else if (meta.sourceType === "X") {
        setTags(["X"]);
      } else {
        setTags([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "URL 메타데이터를 추출하지 못했습니다."
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleAddTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, "");
    if (clean && !tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput("");
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      handleAddTag(tagInput);
    } else if (e.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview || saving) return;

    const finalTags = tagInput.trim()
      ? Array.from(new Set([...tags, tagInput.trim().replace(/^#/, "")]))
      : tags;

    setSaving(true);
    setError(null);
    try {
      await createBookmark({
        url: preview.url,
        title: title.trim() || preview.title,
        description: preview.description,
        archivedContent: archivedContent.trim() || null,
        thumbnailUrl: preview.thumbnailUrl,
        faviconUrl: preview.faviconUrl,
        siteName: preview.siteName,
        sourceType: preview.sourceType,
        authorName: preview.authorName,
        authorHandle: authorHandle.trim() || preview.authorHandle,
        authorAvatar: preview.authorAvatar,
        collectionId: collectionId || null,
        tags: finalTags,
        memo: memo.trim() || null,
      });

      resetDraft();
      await onSaved();
      onNotify("아카이브에 저장했습니다.");
      inputRef.current?.focus();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "저장 중 오류가 발생했습니다."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E4E7EC] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      {/* Main URL input bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleExtract();
        }}
        className="flex items-center gap-2 p-2.5"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
          {extracting ? (
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          ) : (
            <Link2 className="h-4 w-4" />
          )}
        </div>
        <input
          ref={inputRef}
          type="text"
          value={urlInput}
          onChange={(e) => {
            setUrlInput(e.target.value);
            if (error) setError(null);
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text").trim();
            if (/^https?:\/\//i.test(pasted) && !preview) {
              setTimeout(() => handleExtract(pasted), 60);
            }
          }}
          placeholder="Threads, X 또는 저장할 웹 URL을 붙여넣으세요..."
          className="flex-1 bg-transparent text-sm text-[#111827] placeholder:text-slate-400 focus:outline-none"
        />
        {urlInput && !extracting && (
          <button
            type="button"
            onClick={resetDraft}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="입력 지우기"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="submit"
          disabled={!urlInput.trim() || extracting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 transition-colors shrink-0"
        >
          {extracting ? (
            "불러오는 중..."
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              링크 불러오기
            </>
          )}
        </button>
      </form>

      {error && (
        <div className="mx-3 mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Extracted preview & metadata editor */}
      {preview && (
        <form
          onSubmit={handleSave}
          className="border-t border-[#E4E7EC] bg-[#FAFBFD] p-4 rounded-b-xl space-y-3.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge sourceType={preview.sourceType} size="md" />
              {preview.siteName && (
                <span className="text-xs text-slate-500">{preview.siteName}</span>
              )}
              {(preview.sourceType === "THREADS" || preview.sourceType === "X") && (
                <input
                  type="text"
                  value={authorHandle}
                  onChange={(e) => setAuthorHandle(e.target.value)}
                  placeholder="@작성자"
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none w-36"
                />
              )}
            </div>
            <button
              type="button"
              onClick={resetDraft}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
              aria-label="미리보기 닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {preview.extractionWarning && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{preview.extractionWarning}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3">
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  제목
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#111827] focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1">
                  <FileText className="h-3 w-3" />
                  본문 아카이빙 (원문이 사라져도 남도록 편집·붙여넣기 가능)
                </label>
                <textarea
                  value={archivedContent}
                  onChange={(e) => setArchivedContent(e.target.value)}
                  rows={3}
                  placeholder="SNS 게시글 본문이나 핵심 발췌를 붙여넣어 보관하세요."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-700 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none resize-y"
                />
              </div>
            </div>

            {preview.thumbnailUrl && (
              <div className="w-full md:w-44 shrink-0">
                <div className="text-[11px] font-medium text-slate-500 mb-1">
                  썸네일
                </div>
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-video md:aspect-[4/3]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preview.thumbnailUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Organization row: Collection + Tags + Memo */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1">
                <Folder className="h-3 w-3" />
                컬렉션
              </label>
              <select
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="">미분류</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1">
                <Tag className="h-3 w-3" />
                태그 (Enter 또는 쉼표로 추가)
              </label>
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-blue-500">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() =>
                        setTags((prev) => prev.filter((item) => item !== t))
                      }
                      className="hover:text-blue-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagKeyDown}
                  placeholder={tags.length === 0 ? "예: AI, 참고자료" : ""}
                  className="flex-1 min-w-[80px] bg-transparent py-0.5 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1">
              <StickyNote className="h-3 w-3" />내 메모 (선택)
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="왜 저장했는지 한 줄 메모를 남겨두면 나중에 찾기 쉬워요."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetDraft}
              className="rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/60 transition-colors"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  저장 중...
                </>
              ) : (
                "아카이브에 저장"
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
