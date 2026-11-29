"use client";

import { useState, useRef, useMemo } from "react";
import {
  X,
  Upload,
  FileJson,
  Link2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Folder,
  Tag,
} from "lucide-react";
import type { CollectionItem } from "@/lib/types";
import {
  canonicalizeUrlForDedup,
  createBookmark,
  extractUrlMetadata,
  listExistingBookmarkUrlMap,
  updateBookmark,
} from "@/lib/api";

interface BulkImportModalProps {
  open: boolean;
  collections: CollectionItem[];
  defaultCollectionId?: string | null;
  onClose: () => void;
  onCompleted: () => Promise<void>;
}

type DuplicateMode = "skip" | "refresh";

const URL_REGEX = /https?:\/\/[^\s"'<>)\]]+/gi;

function extractUrlsFromText(text: string): string[] {
  const matches = text.match(URL_REGEX) ?? [];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;]+$/, "");
    const key = canonicalizeUrlForDedup(cleaned);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(cleaned);
    }
  }
  return unique;
}

function extractUrlsFromJsonValue(val: unknown, out: string[]) {
  if (!val) return;
  if (typeof val === "string") {
    if (/^https?:\/\//i.test(val.trim())) {
      out.push(val.trim());
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) {
      extractUrlsFromJsonValue(item, out);
    }
    return;
  }
  if (typeof val === "object") {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (
        typeof v === "string" &&
        ["href", "url", "uri", "link", "permalink"].includes(k.toLowerCase()) &&
        /^https?:\/\//i.test(v.trim())
      ) {
        out.push(v.trim());
      } else {
        extractUrlsFromJsonValue(v, out);
      }
    }
  }
}

export function BulkImportModal({
  open,
  collections,
  defaultCollectionId = null,
  onClose,
  onCompleted,
}: BulkImportModalProps) {
  const [tab, setTab] = useState<"paste" | "json">("paste");
  const [rawText, setRawText] = useState("");
  const [jsonFileName, setJsonFileName] = useState<string | null>(null);
  const [jsonUrls, setJsonUrls] = useState<string[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>("skip");
  const [collectionId, setCollectionId] = useState<string>(
    defaultCollectionId || ""
  );
  const [tagText, setTagText] = useState("");

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({
    current: 0,
    total: 0,
    added: 0,
    refreshed: 0,
    skipped: 0,
    failed: 0,
  });
  const [finished, setFinished] = useState(false);
  const cancelRef = useRef(false);

  const detectedUrls = useMemo(() => {
    return tab === "paste" ? extractUrlsFromText(rawText) : jsonUrls;
  }, [tab, rawText, jsonUrls]);

  if (!open) return null;

  const handleClose = () => {
    if (running) return;
    setRawText("");
    setJsonFileName(null);
    setJsonUrls([]);
    setParseError(null);
    setFinished(false);
    setProgress({
      current: 0,
      total: 0,
      added: 0,
      refreshed: 0,
      skipped: 0,
      failed: 0,
    });
    onClose();
  };

  const handleJsonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setJsonFileName(file.name);
    try {
      const content = await file.text();
      const parsed = JSON.parse(content);
      const found: string[] = [];
      extractUrlsFromJsonValue(parsed, found);

      const seen = new Set<string>();
      const unique: string[] = [];
      for (const u of found) {
        const key = canonicalizeUrlForDedup(u);
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(u);
        }
      }

      if (unique.length === 0) {
        setParseError(
          "JSON 파일에서 가져올 URL을 찾지 못했습니다. Meta Threads의 saved_posts.json 형식인지 확인해 주세요."
        );
      }
      setJsonUrls(unique);
    } catch {
      setParseError("올바른 JSON 파일이 아닙니다.");
      setJsonUrls([]);
    }
  };

  const handleStartImport = async () => {
    if (detectedUrls.length === 0 || running) return;

    cancelRef.current = false;
    setRunning(true);
    setFinished(false);
    setParseError(null);

    const commonTags = Array.from(
      new Set(
        tagText
          .split(",")
          .map((t) => t.trim().replace(/^#/, ""))
          .filter(Boolean)
      )
    );

    let existingMap: Map<string, string>;
    try {
      existingMap = await listExistingBookmarkUrlMap();
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "기존 북마크 목록을 확인하지 못했습니다."
      );
      setRunning(false);
      return;
    }

    const total = detectedUrls.length;
    let added = 0;
    let refreshed = 0;
    let skipped = 0;
    let failed = 0;

    setProgress({ current: 0, total, added, refreshed, skipped, failed });

    for (let i = 0; i < total; i++) {
      if (cancelRef.current) break;

      const targetUrl = detectedUrls[i];
      const canonicalKey = canonicalizeUrlForDedup(targetUrl);
      const existingId = existingMap.get(canonicalKey);

      try {
        if (existingId && duplicateMode === "skip") {
          skipped += 1;
        } else {
          const meta = await extractUrlMetadata(targetUrl);
          const autoTags =
            meta.sourceType === "THREADS"
              ? ["Threads"]
              : meta.sourceType === "X"
                ? ["X"]
                : [];
          const mergedTags = Array.from(new Set([...autoTags, ...commonTags]));

          if (existingId && duplicateMode === "refresh") {
            // Preserve user's memo, favorite, read status, collection, and tags
            await updateBookmark(existingId, {
              title: meta.title,
              description: meta.description,
              archivedContent: meta.archivedContent,
              authorName: meta.authorName,
              authorHandle: meta.authorHandle,
            });
            refreshed += 1;
          } else {
            const created = await createBookmark({
              url: meta.url,
              title: meta.title,
              description: meta.description,
              archivedContent: meta.archivedContent,
              thumbnailUrl: meta.thumbnailUrl,
              faviconUrl: meta.faviconUrl,
              siteName: meta.siteName,
              sourceType: meta.sourceType,
              authorName: meta.authorName,
              authorHandle: meta.authorHandle,
              authorAvatar: meta.authorAvatar,
              collectionId: collectionId || null,
              tags: mergedTags,
            });
            existingMap.set(canonicalKey, created.id);
            added += 1;
          }
        }
      } catch {
        failed += 1;
      }

      setProgress({
        current: i + 1,
        total,
        added,
        refreshed,
        skipped,
        failed,
      });
    }

    setRunning(false);
    setFinished(true);
    await onCompleted();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
        onClick={handleClose}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Upload className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#111827]">일괄 가져오기</h2>
              <p className="text-[11px] text-slate-500">
                Threads 저장 목록이나 여러 URL을 한 번에 추가합니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={running}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Input Mode Tabs */}
        <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            disabled={running}
            onClick={() => {
              setTab("paste");
              setParseError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors ${
              tab === "paste"
                ? "bg-white text-[#111827] shadow-xs"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            URL 여러 줄 붙여넣기
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => {
              setTab("json");
              setParseError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors ${
              tab === "json"
                ? "bg-white text-[#111827] shadow-xs"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <FileJson className="h-3.5 w-3.5" />
            JSON 파일 (Meta Export)
          </button>
        </div>

        {/* Tab Body */}
        {tab === "paste" ? (
          <div className="space-y-1.5">
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              disabled={running}
              rows={5}
              placeholder={`한 줄에 하나씩 URL을 붙여넣으세요.\nhttps://www.threads.com/@user/post/...\nhttps://x.com/user/status/...`}
              className="w-full rounded-xl border border-slate-200 bg-[#FAFBFD] p-3 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none resize-y"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>텍스트가 섞여 있어도 URL만 자동 추출합니다.</span>
              <span className="font-semibold text-blue-600 tabular-nums">
                고유 URL {detectedUrls.length}개 감지됨
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#FAFBFD] px-4 py-6 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition-colors">
              <FileJson className="h-6 w-6 text-slate-400 mb-1.5" />
              <span className="text-xs font-medium text-slate-700">
                {jsonFileName || "Threads saved_posts.json 파일 선택"}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-400">
                Meta 계정 센터에서 다운로드한 JSON 파일을 올려주세요
              </span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleJsonUpload}
                disabled={running}
                className="hidden"
              />
            </label>
            {jsonUrls.length > 0 && (
              <div className="text-right text-[11px] font-semibold text-blue-600 tabular-nums">
                고유 URL {jsonUrls.length}개 추출됨
              </div>
            )}
          </div>
        )}

        {parseError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Duplicate Handling Policy */}
        <div className="rounded-xl border border-[#E4E7EC] bg-[#FAFBFD] p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-700">
            중복 URL 처리 방식
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => setDuplicateMode("skip")}
              className={`rounded-lg border p-2.5 text-left transition-colors ${
                duplicateMode === "skip"
                  ? "border-blue-500 bg-blue-50/60 text-blue-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div className="text-xs font-semibold">중복 건너뛰기 (추천)</div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                이미 저장된 링크는 건너뜁니다.
              </div>
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => setDuplicateMode("refresh")}
              className={`rounded-lg border p-2.5 text-left transition-colors ${
                duplicateMode === "refresh"
                  ? "border-blue-500 bg-blue-50/60 text-blue-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div className="text-xs font-semibold">메타데이터만 갱신</div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                제목·본문만 최신화하고 메모·태그는 유지합니다.
              </div>
            </button>
          </div>
        </div>

        {/* Common Collection & Tags */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1">
              <Folder className="h-3 w-3" />
              공통 컬렉션 (선택)
            </label>
            <select
              value={collectionId}
              onChange={(e) => setCollectionId(e.target.value)}
              disabled={running}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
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
              공통 태그 (쉼표로 구분)
            </label>
            <input
              type="text"
              value={tagText}
              onChange={(e) => setTagText(e.target.value)}
              disabled={running}
              placeholder="예: 기존저장, 나중에보기"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Progress / Result */}
        {(running || finished) && (
          <div className="rounded-xl border border-[#E4E7EC] bg-slate-50 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                {running ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                    가져오는 중... ({progress.current} / {progress.total})
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    가져오기 완료
                  </>
                )}
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {progress.total > 0
                  ? `${Math.round((progress.current / progress.total) * 100)}%`
                  : "0%"}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-[#2563EB] transition-all duration-200"
                style={{
                  width:
                    progress.total > 0
                      ? `${(progress.current / progress.total) * 100}%`
                      : "0%",
                }}
              />
            </div>

            <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 pt-0.5 tabular-nums">
              <span>새로 저장: <b>{progress.added}</b></span>
              {progress.refreshed > 0 && (
                <span>갱신됨: <b>{progress.refreshed}</b></span>
              )}
              <span>중복 건너뜀: <b>{progress.skipped}</b></span>
              {progress.failed > 0 && (
                <span className="text-red-600">실패: <b>{progress.failed}</b></span>
              )}
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2 pt-1">
          {running ? (
            <button
              type="button"
              onClick={() => {
                cancelRef.current = true;
              }}
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              중단
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                {finished ? "닫기" : "취소"}
              </button>
              {!finished && (
                <button
                  type="button"
                  onClick={handleStartImport}
                  disabled={detectedUrls.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 transition-colors"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {detectedUrls.length}개 가져오기 시작
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
