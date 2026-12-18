"use client";

import { useState, useEffect } from "react";
import {
  Star,
  CheckCircle2,
  Circle,
  ExternalLink,
  StickyNote,
} from "lucide-react";
import type { BookmarkItem } from "@/lib/types";
import { SourceBadge } from "./SourceBadge";

interface BookmarkCardProps {
  bookmark: BookmarkItem;
  viewMode: "grid" | "list";
  isSelected: boolean;
  readOnly?: boolean;
  onSelect: (bookmark: BookmarkItem) => void;
  onToggleFavorite: (bookmark: BookmarkItem) => void;
  onToggleStatus: (bookmark: BookmarkItem) => void;
  onClickTag: (tagName: string) => void;
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "방금 전";
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}시간 전`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}일 전`;
  return date.toLocaleDateString("ko-KR", {
    month: "short",
    day: "numeric",
  });
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function BookmarkCard({
  bookmark,
  viewMode,
  isSelected,
  readOnly = false,
  onSelect,
  onToggleFavorite,
  onToggleStatus,
  onClickTag,
}: BookmarkCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [bookmark.thumbnailUrl]);

  const isSns =
    bookmark.sourceType === "THREADS" ||
    bookmark.sourceType === "X" ||
    bookmark.sourceType === "INSTAGRAM";
  const isRead = bookmark.status === "READ";
  const bodyPreview = bookmark.archivedContent || bookmark.description;
  const showThumbnail = Boolean(bookmark.thumbnailUrl && !imgFailed);

  if (viewMode === "list") {
    return (
      <article
        onClick={() => onSelect(bookmark)}
        className={`group flex items-start gap-3.5 rounded-xl border bg-white px-4 py-3.5 cursor-pointer transition-colors ${
          isSelected
            ? "border-blue-500 ring-1 ring-blue-500/20"
            : "border-[#E4E7EC] hover:border-slate-300"
        } ${isRead ? "bg-slate-50/60" : ""}`}
      >
        {!readOnly && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleStatus(bookmark);
            }}
            className={`mt-0.5 shrink-0 transition-colors ${
              isRead
                ? "text-emerald-600 hover:text-emerald-700"
                : "text-slate-300 hover:text-blue-600"
            }`}
            title={isRead ? "읽지 않음으로 표시" : "읽음으로 표시"}
            aria-label={isRead ? "읽지 않음으로 표시" : "읽음으로 표시"}
          >
            {isRead ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Circle className="h-4 w-4" />
            )}
          </button>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <SourceBadge sourceType={bookmark.sourceType} />
            {isSns && bookmark.authorHandle ? (
              <span className="text-xs font-medium text-slate-600">
                {bookmark.authorName ? `${bookmark.authorName} ` : ""}
                <span className="text-slate-400">{bookmark.authorHandle}</span>
              </span>
            ) : (
              <span className="text-xs text-slate-400 truncate">
                {bookmark.siteName || getHostname(bookmark.url)}
              </span>
            )}
            <span className="text-[11px] text-slate-400">
              {formatRelativeDate(bookmark.createdAt)}
            </span>
          </div>

          <h3
            className={`text-sm font-semibold leading-snug ${
              isRead ? "text-slate-500" : "text-[#111827]"
            }`}
          >
            {bookmark.title}
          </h3>

          {bodyPreview && (
            <p className="text-xs text-slate-500 line-clamp-1">{bodyPreview}</p>
          )}

          <div className="flex items-center gap-2 flex-wrap pt-1">
            {bookmark.collection && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: bookmark.collection.color }}
                />
                {bookmark.collection.name}
              </span>
            )}
            {bookmark.tags.map(({ tag }) => (
              <button
                key={tag.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickTag(tag.name);
                }}
                className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-blue-50 hover:text-blue-700 transition-colors"
              >
                #{tag.name}
              </button>
            ))}
            {bookmark.memo && (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                <StickyNote className="h-3 w-3" />
                메모
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {readOnly ? (
            bookmark.isFavorite && (
              <span
                className="rounded-md p-1.5 text-amber-500"
                title="즐겨찾기"
              >
                <Star className="h-4 w-4 fill-current" />
              </span>
            )
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(bookmark);
              }}
              className={`rounded-md p-1.5 transition-colors ${
                bookmark.isFavorite
                  ? "text-amber-500 hover:bg-amber-50"
                  : "text-slate-300 hover:bg-slate-100 hover:text-slate-500"
              }`}
              aria-label="즐겨찾기 토글"
            >
              <Star
                className={`h-4 w-4 ${bookmark.isFavorite ? "fill-current" : ""}`}
              />
            </button>
          )}
          <a
            href={bookmark.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            title="원본 링크 열기"
            aria-label="원본 링크 열기"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </article>
    );
  }

  // Grid Card View — differentiated between SNS post cards and Web article cards
  return (
    <article
      onClick={() => onSelect(bookmark)}
      className={`group flex flex-col justify-between rounded-xl border bg-white overflow-hidden cursor-pointer transition-colors ${
        isSelected
          ? "border-blue-500 ring-2 ring-blue-500/15"
          : "border-[#E4E7EC] hover:border-slate-300"
      } ${isRead ? "opacity-80" : ""}`}
    >
      <div>
        {/* Web/YouTube thumbnail header (only when thumbnail exists) */}
        {!isSns && showThumbnail && (
          <div className="aspect-[16/9] w-full overflow-hidden border-b border-[#E4E7EC] bg-slate-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={bookmark.thumbnailUrl!}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          </div>
        )}

        <div className="p-4 space-y-2.5">
          {/* Card top bar: source + author/site + quick actions */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SourceBadge sourceType={bookmark.sourceType} />
              {isSns ? (
                <span className="truncate text-xs font-medium text-slate-600">
                  {bookmark.authorHandle || bookmark.authorName || bookmark.siteName}
                </span>
              ) : (
                <span className="truncate text-xs text-slate-500">
                  {bookmark.siteName || getHostname(bookmark.url)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {readOnly ? (
                bookmark.isFavorite && (
                  <span
                    className="rounded-md p-1 text-amber-500"
                    title="즐겨찾기"
                  >
                    <Star className="h-3.5 w-3.5 fill-current" />
                  </span>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(bookmark);
                    }}
                    className={`rounded-md p-1 transition-colors ${
                      bookmark.isFavorite
                        ? "text-amber-500 hover:bg-amber-50"
                        : "text-slate-300 hover:bg-slate-100 hover:text-slate-600"
                    }`}
                    title="즐겨찾기"
                    aria-label="즐겨찾기"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        bookmark.isFavorite ? "fill-current" : ""
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleStatus(bookmark);
                    }}
                    className={`rounded-md p-1 transition-colors ${
                      isRead
                        ? "text-emerald-600 hover:bg-emerald-50"
                        : "text-slate-300 hover:bg-slate-100 hover:text-blue-600"
                    }`}
                    title={isRead ? "읽지 않음으로 표시" : "읽음으로 표시"}
                    aria-label={isRead ? "읽지 않음으로 표시" : "읽음으로 표시"}
                  >
                    {isRead ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Circle className="h-3.5 w-3.5" />
                    )}
                  </button>
                </>
              )}
              <a
                href={bookmark.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="rounded-md p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                title="원본 열기"
                aria-label="원본 열기"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Title */}
          <h3
            className={`text-[15px] font-semibold leading-snug line-clamp-2 ${
              isRead ? "text-slate-500" : "text-[#111827]"
            }`}
          >
            {bookmark.title}
          </h3>

          {/* SNS quote-style body or Web excerpt */}
          {bodyPreview && (
            <p
              className={
                isSns
                  ? "text-[13px] leading-relaxed text-slate-600 line-clamp-4 whitespace-pre-line border-l-2 border-slate-200 pl-3"
                  : "text-xs leading-relaxed text-slate-500 line-clamp-3"
              }
            >
              {bodyPreview}
            </p>
          )}

          {/* Optional inline SNS media thumbnail */}
          {isSns && showThumbnail && (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 max-h-44">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bookmark.thumbnailUrl!}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
                onError={() => setImgFailed(true)}
              />
            </div>
          )}

          {/* Personal Memo callout */}
          {bookmark.memo && (
            <div className="flex items-start gap-1.5 rounded-lg bg-amber-50/70 border border-amber-200/60 px-2.5 py-2 text-xs text-amber-900">
              <StickyNote className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
              <p className="line-clamp-2 leading-relaxed">{bookmark.memo}</p>
            </div>
          )}
        </div>
      </div>

      {/* Footer: Collection, tags, timestamp */}
      <div className="border-t border-[#F1F3F6] px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          {bookmark.collection && (
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: bookmark.collection.color }}
              />
              {bookmark.collection.name}
            </span>
          )}
          {bookmark.tags.slice(0, 3).map(({ tag }) => (
            <button
              key={tag.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClickTag(tag.name);
              }}
              className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-blue-50 hover:text-blue-700 transition-colors"
            >
              #{tag.name}
            </button>
          ))}
          {bookmark.tags.length > 3 && (
            <span className="text-[11px] text-slate-400">
              +{bookmark.tags.length - 3}
            </span>
          )}
        </div>
        <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
          {formatRelativeDate(bookmark.createdAt)}
        </span>
      </div>
    </article>
  );
}
