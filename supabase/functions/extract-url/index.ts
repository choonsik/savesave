// Supabase Edge Function: extract-url
// 배포: supabase functions deploy extract-url

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type SourceType = "THREADS" | "X" | "INSTAGRAM" | "YOUTUBE" | "WEB";

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("URL을 입력해 주세요.");
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const parsed = new URL(withProtocol);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("http 또는 https URL만 지원합니다.");
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error("로컬 또는 내부 네트워크 주소는 저장할 수 없습니다.");
  }
  return parsed.toString();
}

function detectSourceType(urlStr: string): SourceType {
  const host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, "");
  if (host === "threads.net" || host === "threads.com" || host.endsWith(".threads.net")) {
    return "THREADS";
  }
  if (
    host === "x.com" ||
    host === "twitter.com" ||
    host === "mobile.twitter.com" ||
    host === "mobile.x.com" ||
    host === "fxtwitter.com" ||
    host === "vxtwitter.com"
  ) {
    return "X";
  }
  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    return "INSTAGRAM";
  }
  if (host === "youtube.com" || host === "youtu.be" || host === "m.youtube.com") {
    return "YOUTUBE";
  }
  return "WEB";
}

function decodeHtmlEntities(input: string, preserveNewlines = true): string {
  const decoded = input
    .replace(/\r\n?/g, "\n")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return _;
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(Number(dec));
      } catch {
        return _;
      }
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ");

  if (!preserveNewlines) {
    return decoded.replace(/\s+/g, " ").trim();
  }

  return decoded
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractMeta(html: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`,
      "i"
    ),
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (match?.[1]) {
      const cleaned = decodeHtmlEntities(match[1]);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

function extractTitleTag(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1] ? decodeHtmlEntities(match[1]) : null;
}

function resolveUrl(base: string, relative: string | null): string | null {
  if (!relative) return null;
  try {
    return new URL(relative, base).toString();
  } catch {
    return null;
  }
}

function truncateTitle(text: string, max = 90): string {
  const firstLine =
    text
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.length > 0) || text;
  const single = firstLine.replace(/\s+/g, " ").trim();
  return single.length <= max ? single : `${single.slice(0, max - 1).trimEnd()}…`;
}

async function fetchWithTimeout(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 5000
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
        ...headers,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readHtmlHead(res: Response, maxBytes = 65536): Promise<string> {
  if (!res.body) {
    return await res.text();
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let html = "";
  let totalBytes = 0;

  try {
    while (totalBytes < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      totalBytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) {
        break;
      }
    }
    html += decoder.decode();
  } finally {
    reader.cancel().catch(() => {});
  }

  return html;
}

async function extractThreads(url: string, timeoutMs: number) {
  const handleMatch = new URL(url).pathname.match(/\/@([A-Za-z0-9._]+)/);
  let authorHandle = handleMatch ? `@${handleMatch[1]}` : null;
  let authorName: string | null = null;
  let title = authorHandle ? `${authorHandle}의 Threads 포스트` : "Threads 포스트";
  let description: string | null = null;
  let archivedContent: string | null = null;
  let thumbnailUrl: string | null = null;
  let extractionWarning: string | null = null;

  try {
    const res = await fetchWithTimeout(
      url,
      {
        "User-Agent":
          "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      },
      timeoutMs
    );
    if (res.ok) {
      // If a /share/... URL redirected to /@handle/post/..., extract handle from final URL
      if (!authorHandle && res.url) {
        const redirectedMatch = new URL(res.url).pathname.match(/\/@([A-Za-z0-9._]+)/);
        if (redirectedMatch) authorHandle = `@${redirectedMatch[1]}`;
      }
      const html = await readHtmlHead(res, 98304);
      const ogTitle = extractMeta(html, "og:title");
      const ogDesc =
        extractMeta(html, "og:description") || extractMeta(html, "description");
      const ogImage = resolveUrl(url, extractMeta(html, "og:image"));

      if (ogTitle) {
        const m = ogTitle.match(/^(.+?)\s*\((@[^)]+)\)\s+on\s+Threads/i);
        if (m) {
          authorName = m[1].trim();
          authorHandle = m[2].trim() || authorHandle;
        } else if (!ogTitle.toLowerCase().includes("threads")) {
          authorName = ogTitle;
        }
      }
      if (ogDesc) {
        const cleaned = ogDesc
          .replace(/^\d[\d,.KMB]*\s+Likes?,?\s+\d[\d,.KMB]*\s+Comments?\s*[-–—]\s*/i, "")
          .trim();
        archivedContent = cleaned || ogDesc;
        description = archivedContent;
        title = truncateTitle(archivedContent, 78);
      } else if (ogTitle) {
        title = truncateTitle(ogTitle, 78);
      }
      if (ogImage && !ogImage.includes("static.cdninstagram.com/rsrc.php")) {
        thumbnailUrl = ogImage;
      }
    } else {
      extractionWarning =
        "Threads에서 자동 본문 추출이 제한되었습니다. 아래에서 본문을 직접 붙여넣어 아카이빙할 수 있습니다.";
    }
  } catch {
    extractionWarning =
      "Threads 페이지 연결에 실패했습니다. 본문은 직접 붙여넣어 저장할 수 있습니다.";
  }

  return {
    url,
    title,
    description,
    archivedContent,
    thumbnailUrl,
    faviconUrl: "https://www.threads.net/favicon.ico",
    siteName: "Threads",
    sourceType: "THREADS" as SourceType,
    authorName,
    authorHandle,
    authorAvatar: null,
    extractionWarning,
  };
}

async function extractTwitter(url: string, timeoutMs: number) {
  const segments = new URL(url).pathname.split("/").filter(Boolean);
  let authorHandle =
    segments.length >= 1 && !["i", "home", "explore", "search"].includes(segments[0])
      ? `@${segments[0]}`
      : null;
  let authorName: string | null = null;
  let title = authorHandle ? `${authorHandle}의 X 포스트` : "X 포스트";
  let description: string | null = null;
  let archivedContent: string | null = null;
  let extractionWarning: string | null = null;

  try {
    const oembedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(
      url
    )}&omit_script=true&dnt=true`;
    const res = await fetchWithTimeout(
      oembedUrl,
      { Accept: "application/json" },
      timeoutMs
    );
    if (res.ok) {
      const data = await res.json();
      if (data.author_name) authorName = String(data.author_name).trim();
      if (data.html) {
        const pMatch = String(data.html).match(/<p[^>]*>([\s\S]*?)<\/p>/i);
        if (pMatch?.[1]) {
          const withBreaks = pMatch[1].replace(/<br\s*\/?>/gi, "\n");
          const text = decodeHtmlEntities(withBreaks.replace(/<[^>]+>/g, ""), true);
          if (text) {
            archivedContent = text;
            description = text;
            title = truncateTitle(text, 78);
          }
        }
      }
    } else {
      extractionWarning =
        "X 포스트 본문을 자동으로 불러오지 못했습니다. 비공개 계정이거나 삭제된 글일 수 있습니다.";
    }
  } catch {
    extractionWarning =
      "X oEmbed API 연결에 실패했습니다. 본문을 직접 입력해 아카이빙할 수 있습니다.";
  }

  return {
    url,
    title,
    description,
    archivedContent,
    thumbnailUrl: null,
    faviconUrl: "https://abs.twimg.com/favicons/twitter.3.ico",
    siteName: "X (Twitter)",
    sourceType: "X" as SourceType,
    authorName,
    authorHandle,
    authorAvatar: null,
    extractionWarning,
  };
}

async function extractWeb(url: string, sourceType: SourceType, timeoutMs: number) {
  const parsed = new URL(url);
  const hostname = parsed.hostname.replace(/^www\./, "");
  let title = hostname;
  let description: string | null = null;
  let archivedContent: string | null = null;
  let thumbnailUrl: string | null = null;
  const faviconUrl = `${parsed.origin}/favicon.ico`;
  let siteName = hostname;
  let authorName: string | null = null;
  let extractionWarning: string | null = null;

  try {
    const res = await fetchWithTimeout(url, {}, timeoutMs);
    if (res.ok) {
      const html = await readHtmlHead(res, 65536);
      const ogTitle =
        extractMeta(html, "og:title") ||
        extractMeta(html, "twitter:title") ||
        extractTitleTag(html);
      const ogDesc =
        extractMeta(html, "og:description") ||
        extractMeta(html, "twitter:description") ||
        extractMeta(html, "description");
      const ogImage = resolveUrl(
        url,
        extractMeta(html, "og:image") || extractMeta(html, "twitter:image")
      );
      const ogSite = extractMeta(html, "og:site_name");
      const metaAuthor =
        extractMeta(html, "author") || extractMeta(html, "article:author");

      if (ogTitle) title = truncateTitle(ogTitle, 110);
      if (ogDesc) {
        description = ogDesc;
        archivedContent = ogDesc;
      }
      if (ogImage) thumbnailUrl = ogImage;
      if (ogSite) siteName = ogSite;
      if (metaAuthor) authorName = metaAuthor;
    } else {
      extractionWarning = `페이지 응답 코드(${res.status})로 인해 메타데이터를 일부만 가져왔습니다.`;
    }
  } catch {
    extractionWarning =
      "사이트 연결 시간 초과 또는 차단으로 메타데이터를 가져오지 못했습니다. 제목을 직접 수정해 저장할 수 있습니다.";
  }

  if (sourceType === "YOUTUBE") siteName = "YouTube";
  if (sourceType === "INSTAGRAM") siteName = "Instagram";

  return {
    url,
    title,
    description,
    archivedContent,
    thumbnailUrl,
    faviconUrl,
    siteName,
    sourceType,
    authorName,
    authorHandle: null,
    authorAvatar: null,
    extractionWarning,
  };
}

const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024; // 5MB

function extFromContentType(contentType: string): string | null {
  const mime = contentType.split(";")[0].trim().toLowerCase();
  switch (mime) {
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "image/avif":
      return "avif";
    default:
      return null;
  }
}

async function mirrorThumbnailToStorage(imageUrl: string | null): Promise<string | null> {
  if (!imageUrl) return null;

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return imageUrl;

  const publicPrefix = `${supabaseUrl}/storage/v1/object/public/thumbnails/`;
  if (imageUrl.startsWith(publicPrefix)) return imageUrl;

  try {
    const parsed = new URL(imageUrl);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      isPrivateOrBlockedHost(parsed.hostname)
    ) {
      return null;
    }

    const res = await fetchWithTimeout(
      imageUrl,
      { Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" },
      4500
    );
    if (!res.ok) return imageUrl;

    const contentType = res.headers.get("content-type") || "";
    const ext = extFromContentType(contentType);
    if (!ext) return imageUrl;

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_THUMBNAIL_BYTES) {
      return imageUrl;
    }

    const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuffer);
    const hashHex = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 32);
    const objectName = `${hashHex}.${ext}`;

    const uploadRes = await fetch(
      `${supabaseUrl}/storage/v1/object/thumbnails/${objectName}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          "Content-Type": contentType.split(";")[0].trim(),
          "x-upsert": "true",
          "Cache-Control": "31536000",
        },
        body: arrayBuffer,
      }
    );

    if (!uploadRes.ok) {
      return imageUrl;
    }

    return `${publicPrefix}${objectName}`;
  } catch {
    return imageUrl;
  }
}

async function extractSingleUrl(rawUrl: string, timeoutMs: number) {
  const url = normalizeUrl(rawUrl);
  const sourceType = detectSourceType(url);

  const extracted =
    sourceType === "THREADS"
      ? await extractThreads(url, timeoutMs)
      : sourceType === "X"
        ? await extractTwitter(url, timeoutMs)
        : await extractWeb(url, sourceType, timeoutMs);

  if (extracted.thumbnailUrl) {
    extracted.thumbnailUrl = await mirrorThumbnailToStorage(extracted.thumbnailUrl);
  }

  return extracted;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const rawTimeoutMs = body?.timeoutMs;
    const timeoutMs =
      typeof rawTimeoutMs === "number" && Number.isFinite(rawTimeoutMs)
        ? Math.min(Math.max(Math.round(rawTimeoutMs), 1500), 7000)
        : 4500;

    // Batch mode: { urls: string[], timeoutMs?: number }
    if (Array.isArray(body?.urls)) {
      const rawUrls = (body.urls as unknown[])
        .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
        .slice(0, 25);

      const results = await Promise.all(
        rawUrls.map(async (rawUrl) => {
          try {
            return await extractSingleUrl(rawUrl, timeoutMs);
          } catch (err) {
            return {
              url: rawUrl,
              title: rawUrl,
              description: null,
              archivedContent: null,
              thumbnailUrl: null,
              faviconUrl: null,
              siteName: null,
              sourceType: "WEB" as SourceType,
              authorName: null,
              authorHandle: null,
              authorAvatar: null,
              extractionWarning:
                err instanceof Error
                  ? err.message
                  : "URL 메타데이터를 추출하지 못했습니다.",
            };
          }
        })
      );

      return new Response(JSON.stringify({ results }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Single URL mode (backward compatible): { url: string, timeoutMs?: number }
    const rawUrl = body?.url;
    if (!rawUrl || typeof rawUrl !== "string") {
      return new Response(
        JSON.stringify({ error: "추출할 URL을 입력해 주세요." }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const metadata = await extractSingleUrl(rawUrl, timeoutMs);

    return new Response(JSON.stringify(metadata), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "URL 메타데이터를 추출하지 못했습니다.";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
