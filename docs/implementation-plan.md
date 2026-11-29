# SaveSave — SNS & URL 아카이브 웹 서비스 MVP 구현 계획

SNS(Threads, X 등)에서 나중에 보기 위해 저장하거나 웹 URL을 체계적으로 모아두고 다시 꺼내 쓰는 **개인용 로컬 우선 아카이브 웹 서비스**를 구축합니다.

---

## 1. 기술 스택 및 프로젝트 구조

- **Framework**: Next.js (App Router) + TypeScript
- **Styling**: Tailwind CSS + Lucide Icons
- **Database**: SQLite + Prisma ORM (`prisma/dev.db` — 별도 서버 설치 없이 즉시 실행)
- **Metadata & SNS Extraction**: `cheerio` + 플랫폼별 전용 파서 (Threads, X, 일반 웹/YouTube/Instagram)

```text
savesave/
├── docs/
│   └── implementation-plan.md       # MVP 구현 계획 문서
├── prisma/
│   ├── schema.prisma                # Bookmark, Collection, Tag, BookmarkTag 모델
│   └── seed.ts                      # 초기 체험용 샘플 데이터 (Threads/X/아티클)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── extract/route.ts             # URL 메타데이터·SNS 본문 추출
│   │   │   ├── bookmarks/route.ts           # 목록 조회(검색/필터) 및 저장
│   │   │   ├── bookmarks/[id]/route.ts      # 상세 조회, 수정(상태/메모/태그/컬렉션), 삭제
│   │   │   ├── collections/route.ts         # 컬렉션 목록 조회 및 생성
│   │   │   ├── collections/[id]/route.ts    # 컬렉션 수정 및 삭제
│   │   │   └── tags/route.ts                # 태그 목록 및 카운트
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx                         # 메인 아카이브 워크스페이스 진입점
│   ├── components/
│   │   ├── ArchiveWorkspace.tsx             # 전체 상태, 검색/출처 필터, 정렬, 보기 전환
│   │   ├── Sidebar.tsx                      # 뷰(전체/나중에 보기/즐겨찾기/읽음), 컬렉션, 태그
│   │   ├── QuickSaveBar.tsx                 # URL 붙여넣기 즉시 추출 및 저장 바
│   │   ├── BookmarkCard.tsx                 # SNS 특화 카드(Threads/X) 및 웹 아티클 카드
│   │   ├── BookmarkDetailDrawer.tsx         # 우측 슬라이드 상세 패널(본문 아카이빙, 메모, 태그 편집)
│   │   └── SourceBadge.tsx                  # 플랫폼별 아이콘 및 배지
│   └── lib/
│       ├── prisma.ts
│       ├── types.ts
│       └── extractors/                      # 플랫폼별 메타데이터·본문 파서
│           ├── index.ts
│           ├── utils.ts
│           ├── threads.ts
│           ├── twitter.ts
│           └── web.ts
```

---

## 2. 데이터 모델 (`prisma/schema.prisma`)

- **`Bookmark`**
  - 기본 정보: `id`, `url`, `title`, `description`, `archivedContent` (SNS 본문/발췌 아카이빙)
  - 미디어/출처: `thumbnailUrl`, `faviconUrl`, `siteName`, `sourceType` (`THREADS` | `X` | `INSTAGRAM` | `YOUTUBE` | `WEB`)
  - 작성자(SNS 특화): `authorName`, `authorHandle` (`@username`), `authorAvatar`
  - 관리 상태: `status` (`UNREAD` | `READ`), `isFavorite` (boolean), `memo` (개인 메모)
  - 분류/시간: `collectionId` (nullable FK), `tags` (`BookmarkTag` M:N), `createdAt`, `updatedAt`, `readAt`
- **`Collection`**
  - `id`, `name`, `icon`, `color`, `sortOrder`, `createdAt`, `updatedAt`
- **`Tag`**
  - `id`, `name` (unique), `createdAt`

---

## 3. SNS & URL 메타데이터 추출 전략

SNS 플랫폼은 스크래핑 제한이나 로그인 벽이 있는 경우가 많아, **플랫폼별 다단계 추출 + 수동 보완** 구조로 안정성을 확보합니다.

1. **Threads (`threads.net`, `threads.com`)**
   - URL에서 작성자 핸들(`@handle`) 파싱
   - HTML `og:title`, `og:description`, `og:image` 추출로 포스트 본문·작성자·이미지 확보
   - 본문이 잘리거나 비공개/로그인 제한으로 추출이 불완전할 경우, 저장 미리보기/상세 패널에서 **본문 붙여넣기(아카이빙) 편집** 즉시 지원
2. **X / Twitter (`x.com`, `twitter.com`)**
   - 공개 oEmbed API (`https://publish.twitter.com/oembed`) 우선 호출로 작성자·본문 텍스트 안정적 추출
   - 실패 시 안내 문구와 함께 수동 본문 입력 지원
3. **일반 웹 / YouTube / Instagram**
   - `cheerio`로 `og:*`, `twitter:*`, `<title>`, `<meta name="description">`, 파비콘 및 본문 앞 단락 발췌 추출

---

## 4. UI / UX 디자인 방향

- **컨셉**: 정보 밀도가 정돈된 **개인 리서치 라이브러리 & 리딩 데스크**
- **컬러 시스템**:
  - 배경 `#F7F8FA`, 카드 표면 `#FFFFFF`, 경계선 `#E4E7EC`
  - 기본 텍스트 `#111827`, 보조 텍스트 `#4B5563` / `#6B7280`
  - 포인트 액센트(저장/선택) `#2563EB`, 즐겨찾기 `#D97706`
- **핵심 UX**:
  - **상단 Quick-Save 바**: URL을 붙여넣으면 즉시 메타데이터를 미리 불러오고, 컬렉션·태그·간단 메모를 붙여 저장 (`/` 단축키로 검색 포커스)
  - **SNS 특화 카드**: Threads/X 항목은 깨진 썸네일 대신 **작성자 핸들 + 플랫폼 배지 + 인용형 본문 미리보기**로 표시하고, 웹 아티클은 썸네일 + 도메인 + 제목/요약 형태로 구분해 표시
  - **우측 상세 드로어**: 카드를 클릭하면 페이지를 벗어나지 않고 아카이빙된 본문 읽기/편집, 읽음/즐겨찾기 전환, 메모 작성, 태그·컬렉션 변경 가능

---

## 5. 검증 계획 및 완료 기준

1. `npx prisma db push` 및 시드 데이터 주입 후 로컬 개발 서버(`npm run dev`) 실행
2. 실제 브라우저에서 다음 핵심 흐름 검증:
   - Threads / X / 일반 웹 URL 입력 → 메타데이터 자동 추출 및 저장
   - 컬렉션 생성 및 북마크 분류, 태그 추가/필터링
   - 검색어 입력(제목·본문·메모·작성자 통합 검색) 및 출처/상태 필터 동작
   - 상세 드로어에서 읽음 처리, 즐겨찾기 토글, 메모 작성 후 새로고침 시 영속성 확인
