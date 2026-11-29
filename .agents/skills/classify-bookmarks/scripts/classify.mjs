#!/usr/bin/env node
/**
 * SaveSave Bookmark Auto-Classifier
 * Reads exported uncategorized bookmarks JSON (from `supabase db query --remote --read-only -o json`)
 * and generates an idempotent SQL transaction to create collections, assign collection_id, and attach tags.
 *
 * Usage:
 *   node .agents/skills/classify-bookmarks/scripts/classify.mjs <input.json> [output.sql]
 */

import fs from "node:fs";

const COLLECTIONS = [
  { name: "AI 코딩 · 에이전트", icon: "folder", color: "#2563EB", sortOrder: 1 },
  { name: "AI 트렌드 · 모델 · 툴", icon: "folder", color: "#7C3AED", sortOrder: 2 },
  { name: "개발 · 오픈소스 · 테크", icon: "folder", color: "#059669", sortOrder: 3 },
  { name: "디자인 · 크리에이티브", icon: "folder", color: "#DB2777", sortOrder: 4 },
  { name: "비즈니스 · 커리어 · 경제", icon: "folder", color: "#D97706", sortOrder: 5 },
  { name: "인사이트 · 마인드셋 · 글귀", icon: "folder", color: "#0891B2", sortOrder: 6 },
  { name: "일상 · 맛집 · 취미", icon: "folder", color: "#EA580C", sortOrder: 7 },
  { name: "본문 미추출 (확인 필요)", icon: "folder", color: "#64748B", sortOrder: 8 },
];

const CATEGORY_RULES = [
  {
    name: "AI 코딩 · 에이전트",
    authorHints: new Set([
      "@unclejobs.ai",
      "@think.5x",
      "@vibe.itji",
      "@feelfree_ai",
      "@k1utch_ai",
      "@aislash.official",
      "@nam_ai_ai",
    ]),
    patterns: [
      { re: /claude\s*code|클로드\s*코드|cursor|커서|windsurf|윈드서프|opencode|codex|코덱스|antigravity|안티그래비티|aider|cline|roo\s*code/i, weight: 4 },
      { re: /\bmcp\b|skill\.md|k-스킬|스킬|에이전트|agentic|에이전틱|바이브\s*코딩|vibe\s*cod|하네스|harness|서브에이전트|오케스트레이션/i, weight: 3 },
      { re: /프롬프트|prompt|\brag\b|벡터\s*db|랭체인|langchain|langgraph|crewai|autogen|워크플로우|자동화|n8n|make\.com|zapier/i, weight: 2.5 },
      { re: /claude.*architect|ai.*코딩|ai.*코드|코드.*작성|ai\s*엔지니어|개발.*에이전트|코딩.*에이전트|마크다운.*github|openclaw|오픈클로/i, weight: 3 },
    ],
  },
  {
    name: "AI 트렌드 · 모델 · 툴",
    authorHints: new Set([
      "@choi.openai",
      "@aitrendnews.kr",
      "@aicoffeechat",
      "@jh_aicafe",
      "@ai.mogoo",
      "@opencore.ai",
      "@prompt_what",
    ]),
    patterns: [
      { re: /openai|오픈ai|anthropic|앤트로픽|앤쓰로픽|gemini|제미나이|chatgpt|챗gpt|gpt-?[45]|claude|클로드|opus|sonnet|haiku|deepseek|딥시크|llama|grok|그록|perplexity|퍼플렉시티|notebooklm|노트북lm|qwen|mistral/i, weight: 3 },
      { re: /elevenlabs|일레븐랩스|sora|소라|kling|runway|suno|수노|whisper|tts|음성\s*모델|멀티모달|추론\s*모델|파인튜닝|벤치마크|토큰|컨텍스트|모델\s*출시/i, weight: 2.5 },
      { re: /\bai\b|인공지능|생성형|llm|인공\s*지능/i, weight: 1.5 },
    ],
  },
  {
    name: "개발 · 오픈소스 · 테크",
    authorHints: new Set([
      "@geeknewshada",
      "@jvisualschool",
      "@chris_gomdori",
      "@bunniesossdev",
      "@korean.henry",
      "@tangokorea",
    ]),
    patterns: [
      { re: /github|깃허브|오픈소스|open\s*source|라이브러리|프레임워크|엔진|\bapi\b|\bsdk\b|\bcli\b|터미널|리눅스|docker|도커|쿠버네티스|supabase|next\.?js|react|typescript|python|파이썬|rust|sql|postgres|json|데이터베이스/i, weight: 3 },
      { re: /알고리즘|정규\s*표현식|regex|컴파일러|아키텍처|백엔드|프론트엔드|풀스택|배포|서버|클라우드|보안|해킹|소프트웨어|엔지니어링|개발자|프로그래밍|코딩|앱\s*개발|웹\s*개발|godot|mujoco|브라우저|hwp|확장\s*프로그램|무료\s*소프트웨어|화면\s*녹화|html|대시보드/i, weight: 2.5 },
    ],
  },
  {
    name: "디자인 · 크리에이티브",
    authorHints: new Set(["@native_jeong", "@mrsakuga", "@aicoach_bb", "@anabellelee03"]),
    patterns: [
      { re: /디자인|design|ui\/ux|\bux\b|\bui\b|피그마|figma|타이포|폰트|글꼴|손글씨|색상|컬러|배색|레이아웃|css|애니메이션|모션|3d|블렌더|blender/i, weight: 3.5 },
      { re: /미드저니|midjourney|스테이블|이미지\s*생성|프로필\s*사진|일러스트|만화|웹툰|캐릭터|드로잉|스케치|연필|포스터|로고|브랜딩|영상\s*편집|썸네일|슬라이드|ppt|애니/i, weight: 3 },
    ],
  },
  {
    name: "비즈니스 · 커리어 · 경제",
    authorHints: new Set([
      "@aipreneur_j",
      "@youngtakjo",
      "@chris__founder",
      "@geumverse_ai",
      "@sandpia_com",
    ]),
    patterns: [
      { re: /창업|스타트업|1인\s*개발|인디\s*해커|사이드\s*프로젝트|수익화|매출|비즈니스|사업|마케팅|그로스|세일즈|고객|기획|\bpm\b|프로덕트|builder|빌더|채용|이직|면접|연봉|커리어|직무|포지션|회사|조직|리더십|팀장|대표/i, weight: 3 },
      { re: /주식|투자|반도체|시장|경제|부동산|금리|환율|비트코인|엔비디아|nvidia|애플|구글|메타|테슬라|빅테크|달러|억|밸류에이션|매각|인수/i, weight: 2.5 },
    ],
  },
  {
    name: "인사이트 · 마인드셋 · 글귀",
    authorHints: new Set([
      "@super_writer12",
      "@type4graphic",
      "@bookk_bookk1",
      "@demian_jinkang",
      "@nudgelab_official",
      "@king_of_insight",
      "@moving_cursor",
      "@grit.grindit",
      "@ziinsim",
      "@dreamcoach3",
      "@hyunegeul",
      "@myoungsub_kim",
      "@golden_homeward",
      "@dahyun.kong",
      "@mancci8487",
      "@hazelnut05170",
      "@nod_wolf",
      "@mingformation",
      "@atelier_23415",
      "@jane__moment",
    ]),
    patterns: [
      { re: /심리학|뇌과학|습관|집중|몰입|생산성|시간\s*관리|공부|학습|독서|책|글쓰기|에세이|철학|인생|살다보니까|성공|실패|성장|마인드|동기부여|조언|명언|교수|아나운서|인터뷰|생각|관점|태도|관계|소통|대화|표현|영어|언어/i, weight: 2.5 },
      { re: /중용|존중|마음|지혜|미덕|비밀|실력|슬픈|친절|결국|알랭\s*드\s*보통|오타니|나아가라|해야지|했다|나이|사람들|자신|한마디/i, weight: 2 },
    ],
  },
  {
    name: "일상 · 맛집 · 취미",
    authorHints: new Set([
      "@bapmap_korea",
      "@nangman_muk",
      "@alcohol_fully",
      "@tigers_hju",
      "@bell_tiger70",
      "@chojaephil",
      "@salli_m81",
      "@sung._.j",
    ]),
    patterns: [
      { re: /맛집|카페|식당|음식|레시피|요리|커피|술|와인|위스키|먹방|마포|강남|성수|여행|호텔|서울|제주|일본|도쿄|운동|헬스|러닝|다이어트|건강|수면|패션|옷|향수|인테리어|물건|아이템/i, weight: 3.5 },
      { re: /음악|노래|무한반복|영화|드라마|넷플릭스|게임|유머|ㅋㅋ|ㅎㅎ|웃긴|아빠|가족|육아|고양이|강아지|지지율|사태|대결|퍼옴|충주맨/i, weight: 2.5 },
    ],
  },
];

const TAG_RULES = [
  { tag: "ClaudeCode", re: /claude\s*code|클로드\s*코드/i },
  { tag: "Claude", re: /claude|클로드|anthropic|앤트로픽|opus|sonnet/i },
  { tag: "OpenAI", re: /openai|오픈ai|chatgpt|챗gpt|gpt-?[45]|codex|코덱스/i },
  { tag: "Gemini", re: /gemini|제미나이|구글\s*ai|notebooklm/i },
  { tag: "MCP", re: /\bmcp\b/i },
  { tag: "에이전트", re: /에이전트|agentic|에이전틱|하네스|harness|서브에이전트/i },
  { tag: "프롬프트", re: /프롬프트|prompt/i },
  { tag: "바이브코딩", re: /바이브\s*코딩|vibe\s*cod|cursor|커서|windsurf|opencode/i },
  { tag: "오픈소스", re: /github|깃허브|오픈소스|open\s*source/i },
  { tag: "디자인", re: /디자인|design|ui\/ux|피그마|figma|폰트|글꼴|색상|미드저니/i },
  { tag: "창업·1인개발", re: /창업|1인\s*개발|인디\s*해커|스타트업|수익화|빌더|builder/i },
  { tag: "커리어", re: /채용|이직|면접|커리어|직무|포지션|연봉/i },
  { tag: "인사이트", re: /심리학|철학|인생|습관|공부|독서|글쓰기|명언|관점|태도/i },
  { tag: "맛집·여행", re: /맛집|카페|식당|레시피|여행|커피|와인|위스키/i },
];

function isMissingContent(row) {
  const title = (row.title || "").trim();
  const snippet = (row.snippet || "").trim();
  const genericTitle =
    /의 Threads 포스트$|^Threads 포스트$|^Threads에 가입하여|^Threads의 .+님/.test(title) ||
    /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(title);
  const emptySnippet =
    !snippet ||
    /^Threads에 가입하여/.test(snippet) ||
    /^팔로워\s[\d,.만천]+/.test(snippet);
  return genericTitle && emptySnippet;
}

function classifyBookmark(row) {
  if (isMissingContent(row)) {
    return { collection: "본문 미추출 (확인 필요)", tags: [] };
  }

  const title = (row.title || "").trim();
  const snippet = (row.snippet || "").trim();
  const author = (row.author_handle || "").trim().toLowerCase();
  const text = `${title}\n${snippet}`;

  let bestName = null;
  let bestScore = 0;

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    if (author && rule.authorHints.has(author)) {
      score += 2.2;
    }
    for (const p of rule.patterns) {
      if (p.re.test(text)) {
        score += p.weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestName = rule.name;
    }
  }

  // Fallback heuristic when no explicit rule matched
  if (!bestName) {
    if (row.source_type === "WEB") {
      bestName = "개발 · 오픈소스 · 테크";
    } else if (/[?!~ㅋㅎ😊😅🙏🔥]/.test(title) && title.length < 35) {
      bestName = "일상 · 맛집 · 취미";
    } else {
      bestName = "인사이트 · 마인드셋 · 글귀";
    }
  }

  const tags = [];
  for (const tr of TAG_RULES) {
    if (tr.re.test(text)) {
      tags.push(tr.tag);
      if (tags.length >= 3) break;
    }
  }

  return { collection: bestName, tags };
}

function sqlEscape(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

function main() {
  const inputPath = process.argv[2];
  const outputSqlPath = process.argv[3];

  if (!inputPath) {
    console.error("Usage: node classify.mjs <input.json> [output.sql]");
    process.exit(1);
  }

  const rawText = fs.readFileSync(inputPath, "utf8");
  const jsonStart = rawText.indexOf("{");
  const parsed = rawText.trim().startsWith("[")
    ? JSON.parse(rawText)
    : JSON.parse(rawText.slice(jsonStart)).rows;

  const rows = Array.isArray(parsed) ? parsed : [];
  if (rows.length === 0) {
    console.log("No uncategorized bookmarks found.");
    return;
  }

  const userIds = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean)));
  const counts = {};
  const tagCounts = {};
  const classified = rows.map((row) => {
    const res = classifyBookmark(row);
    counts[res.collection] = (counts[res.collection] || 0) + 1;
    for (const t of res.tags) {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    }
    return { ...row, ...res };
  });

  console.log("=== Classification Summary ===");
  console.log(`Total: ${rows.length}`);
  console.log("Collections:", counts);
  console.log("Tags:", tagCounts);

  if (!outputSqlPath) return;

  const lines = [];
  lines.push("BEGIN;");
  lines.push("");

  // 1. Ensure collections exist for each user (idempotent)
  for (const uid of userIds) {
    for (const col of COLLECTIONS) {
      lines.push(
        `INSERT INTO public.collections (user_id, name, icon, color, sort_order) ` +
          `SELECT ${sqlEscape(uid)}::uuid, ${sqlEscape(col.name)}, ${sqlEscape(col.icon)}, ${sqlEscape(col.color)}, ${col.sortOrder} ` +
          `WHERE NOT EXISTS (SELECT 1 FROM public.collections WHERE user_id = ${sqlEscape(uid)}::uuid AND name = ${sqlEscape(col.name)});`
      );
    }
  }
  lines.push("");

  // 2. Bulk update bookmarks.collection_id (only where currently NULL)
  const updateValues = classified.map(
    (item) =>
      `(${sqlEscape(item.id)}::uuid, ${sqlEscape(item.user_id)}::uuid, ${sqlEscape(item.collection)})`
  );
  lines.push(
    `WITH mapping(bookmark_id, user_id, collection_name) AS (VALUES\n  ${updateValues.join(",\n  ")}\n)`
  );
  lines.push(
    `UPDATE public.bookmarks b ` +
      `SET collection_id = c.id ` +
      `FROM mapping m ` +
      `JOIN public.collections c ON c.user_id = m.user_id AND c.name = m.collection_name ` +
      `WHERE b.id = m.bookmark_id AND b.collection_id IS NULL;`
  );
  lines.push("");

  // 3. Upsert tags
  const uniqueUserTags = new Set();
  const tagInsertValues = [];
  for (const item of classified) {
    for (const tag of item.tags) {
      const key = `${item.user_id}:${tag}`;
      if (!uniqueUserTags.has(key)) {
        uniqueUserTags.add(key);
        tagInsertValues.push(`(${sqlEscape(item.user_id)}::uuid, ${sqlEscape(tag)})`);
      }
    }
  }
  if (tagInsertValues.length > 0) {
    lines.push(
      `INSERT INTO public.tags (user_id, name) VALUES\n  ${tagInsertValues.join(",\n  ")}\nON CONFLICT (user_id, name) DO NOTHING;`
    );
    lines.push("");
  }

  // 4. Link bookmark_tags
  const linkValues = [];
  for (const item of classified) {
    for (const tag of item.tags) {
      linkValues.push(
        `(${sqlEscape(item.id)}::uuid, ${sqlEscape(item.user_id)}::uuid, ${sqlEscape(tag)})`
      );
    }
  }
  if (linkValues.length > 0) {
    lines.push(
      `WITH tag_links(bookmark_id, user_id, tag_name) AS (VALUES\n  ${linkValues.join(",\n  ")}\n)`
    );
    lines.push(
      `INSERT INTO public.bookmark_tags (bookmark_id, tag_id) ` +
        `SELECT tl.bookmark_id, t.id ` +
        `FROM tag_links tl ` +
        `JOIN public.tags t ON t.user_id = tl.user_id AND t.name = tl.tag_name ` +
        `ON CONFLICT (bookmark_id, tag_id) DO NOTHING;`
    );
    lines.push("");
  }

  lines.push("COMMIT;");
  fs.writeFileSync(outputSqlPath, lines.join("\n"), "utf8");
  console.log(`Generated SQL: ${outputSqlPath} (${lines.length} lines)`);
}

main();
