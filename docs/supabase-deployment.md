# SaveSave — GitHub Pages + Supabase 무료 배포 가이드

SaveSave는 **정적 Next.js(`output: "export"`) → GitHub Pages**와 **Supabase (Auth + PostgreSQL RLS + Edge Function)** 조합으로 **완전 무료**로 운영할 수 있도록 구성되어 있습니다.

> **무료 플랜 참고 사항**
> - **GitHub Pages**: Public 저장소 기준 완전 무료 (정적 호스팅, HTTPS 자동 지원)
> - **Supabase Free Plan**: DB 500MB, MAU 50,000명, Edge Functions 월 500,000회 호출 무료
> - *주의*: Supabase 무료 프로젝트는 **7일간 DB 활동이 전혀 없으면 자동 일시정지(pause)** 되며, 대시보드에서 버튼 한 번으로 다시 켤 수 있습니다.

---

## 1. Supabase 프로젝트 생성 및 DB(RLS) 적용

1. [Supabase](https://supabase.com)에서 새 프로젝트를 생성합니다 (리전: `ap-northeast-2` Seoul 권장).
2. **SQL Editor → New query**를 열고 [supabase/schema.sql](../supabase/schema.sql) 전체를 붙여넣어 **Run** 합니다.
   - `collections`, `tags`, `bookmarks`, `bookmark_tags` 테이블과 본인 데이터만 접근 가능한 **RLS(Row Level Security)** 정책이 자동 생성됩니다.
3. **Project Settings → API**에서 두 값을 복사합니다:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` 키 → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

---

## 2. (권장) URL/SNS 메타데이터 추출 Edge Function 배포

브라우저 CORS 제한 없이 Threads, X, 일반 웹 링크의 제목·썸네일·본문을 자동 추출하려면 Edge Function을 1회 배포합니다. (배포하지 않아도 기본 URL 파싱 + 수동 편집 모드로 저장은 정상 동작합니다.)

```bash
# Supabase CLI 로그인 및 프로젝트 연결
npx supabase login
npx supabase link --project-ref <YOUR_PROJECT_REF>

# extract-url Edge Function 배포
npx supabase functions deploy extract-url
```

---

## 3. Supabase Auth 리다이렉트 URL 등록

Supabase 대시보드의 **Authentication → URL Configuration**에서 아래 주소를 **Redirect URLs**에 추가합니다:

- 로컬 개발용: `http://localhost:3000/auth/callback/`
- GitHub Pages 배포용: `https://<GITHUB_ID>.github.io/<REPO_NAME>/auth/callback/`

*(선택)* Google 로그인을 쓰려면 **Authentication → Providers → Google**을 활성화하세요.

---

## 4. GitHub Pages 자동 배포 설정

이미 [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) 워크플로우가 포함되어 있습니다.

1. 이 프로젝트를 GitHub 저장소에 push 합니다 (`main` 브랜치).
2. GitHub 저장소 **Settings → Secrets and variables → Actions → New repository secret**에서 아래 2개를 등록합니다:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 선택합니다.
4. `main` 브랜치에 push하면 자동으로 `out/` 정적 빌드 후 `https://<GITHUB_ID>.github.io/<REPO_NAME>/`에 배포됩니다.

---

## 5. 로컬에서 개발·테스트하기

1. `.env.example`을 복사해 `.env.local`을 만들고 Supabase URL/Anon Key를 입력합니다.
2. 실행:
   ```bash
   npm run dev
   ```
3. `http://localhost:3000/login`에서 회원가입·로그인 후 바로 사용할 수 있습니다.
