# Render 배포 가이드 (Blueprint)

[Render](https://render.com)에 **COZY my_cafe**를 배포합니다.  
수동으로 서비스를 여러 번 만드는 대신, 루트의 [`render.yaml`](../render.yaml) **한 파일**로 DB·API·프론트를 한꺼번에 생성합니다.

GitHub 저장소: https://github.com/braveheartJon/my_cafe

---

## 배포 구성

| Render 리소스 | 서비스 이름 | 역할 |
|---------------|-------------|------|
| PostgreSQL | `my-cafe-db` | 메뉴·주문·재고 DB |
| Web Service | `my-cafe-api` | Express API (`server/`) |
| Static Site | `my-cafe` | React 프론트 (`dist`) |

```mermaid
flowchart LR
  User[브라우저]
  Web[my-cafe\nStatic Site]
  API[my-cafe-api\nWeb Service]
  DB[(my-cafe-db\nPostgreSQL)]

  User --> Web
  Web -->|VITE_API_URL/api| API
  API --> DB
```

---

## 배포에 쓰는 파일

| 파일 | 설명 |
|------|------|
| [`render.yaml`](../render.yaml) | Blueprint 정의 (DB + API + 프론트) |
| `src/api/client.ts` | Render에서 `VITE_API_URL`로 API 주소 자동 연결 |
| `server/package.json` | `tsx`를 dependencies에 포함 (Render `npm start`용) |

### `render.yaml`이 하는 일

- **PostgreSQL** `my-cafe-db` 생성
- **API** `server/` 배포, `DATABASE_URL`을 DB에 자동 연결
- **프론트** `npm run build` → `dist` 배포, API URL(`VITE_API_URL`)을 `my-cafe-api`에 자동 연결

로컬 개발은 기존처럼 Vite 프록시 `/api`를 사용합니다. Render만 `VITE_API_URL`을 씁니다.

---

## 배포 절차 (4단계)

### 1단계: GitHub에 올리기

`render.yaml`이 **main** 브랜치에 있어야 Blueprint가 인식합니다.

```bash
git add render.yaml docs/render-deploy.md src/api/client.ts server/package.json
git commit -m "Render Blueprint 배포 설정"
git push origin main
```

---

### 2단계: Render Blueprint 적용

1. https://dashboard.render.com 접속 (GitHub 계정 연동)
2. **New +** → **Blueprint**
3. 저장소 **`braveheartJon/my_cafe`** 선택
4. **`render.yaml`** 내용 확인 후 **Apply**
5. 아래 3개가 생성·배포될 때까지 대기 (상태 **Live**)
   - `my-cafe-db` (PostgreSQL)
   - `my-cafe-api` (Web Service)
   - `my-cafe` (Static Site)

---

### 3단계: DB 초기화 (최초 1회만)

Blueprint만으로는 DB 테이블이 없습니다. **처음 한 번만** Shell에서 실행합니다.

1. Render 대시보드 → **`my-cafe-api`** 선택
2. **Shell** 탭
3. 명령 실행:

```bash
npm run db:init
```

성공 메시지: `Database initialized successfully.`

> ⚠️ `db:init`은 `schema.sql`로 테이블을 DROP 후 다시 만듭니다. **운영 중에는 다시 실행하지 마세요.**

---

### 4단계: 동작 확인

| 확인 항목 | URL / 방법 |
|-----------|------------|
| API 헬스 | `https://my-cafe-api.onrender.com/api/health` → `{"ok":true}` |
| 메뉴 API | `https://my-cafe-api.onrender.com/api/menus` → JSON 배열 |
| **앱 접속** | 대시보드 **`my-cafe`** 서비스의 URL (Static Site) |

앱에서 확인할 것:

- 주문하기: 메뉴·수량·옵션 → 담기 → 주문하기
- 관리자: 대시보드, 재고, 주문 상태

---

## 이후 업데이트

코드 수정 후 GitHub에 push하면 Blueprint에 연결된 서비스가 **자동 재배포**됩니다.

```bash
git add .
git commit -m "변경 설명"
git push origin main
```

환경 변수를 바꾼 경우에는 Render 대시보드에서 해당 서비스 **Manual Deploy**가 필요할 수 있습니다.

---

## 환경 변수

### Render가 자동 설정 (Blueprint)

| 서비스 | 변수 | 출처 |
|--------|------|------|
| `my-cafe-api` | `DATABASE_URL` | PostgreSQL `my-cafe-db` |
| `my-cafe` | `VITE_API_URL` | `my-cafe-api`의 `RENDER_EXTERNAL_URL` |

### 로컬 vs Render

| 환경 | API 호출 |
|------|----------|
| 로컬 `npm run dev` | `/api` (Vite 프록시 → localhost:3001) |
| Render | `https://my-cafe-api.onrender.com/api` (`VITE_API_URL` + `/api`) |

### 수동 설정이 필요할 때 (선택)

Static Site **`my-cafe`** → Environment:

- `VITE_API_BASE` = `https://my-cafe-api.onrender.com/api`  
  **또는**
- `VITE_API_URL` = `https://my-cafe-api.onrender.com` (`client.ts`가 `/api`를 붙임)

---

## 자주 묻는 문제

| 증상 | 해결 |
|------|------|
| 프론트에 메뉴가 안 보임 | 3단계 `npm run db:init` 실행 여부 확인 |
| API 연결 / 네트워크 오류 | `my-cafe-api`가 **Live**인지, `/api/health` 확인 |
| 첫 접속만 매우 느림 | Free Web Service 슬립 — 30초~1분 후 재시도 |
| Blueprint에 `render.yaml`이 안 보임 | `main` 브랜치에 push 되었는지 확인 |
| API 빌드 실패 | `my-cafe-api` → **Logs** 탭에서 `npm install` 오류 확인 |

---

## Free 플랜 참고

- Web Service는 15분 미사용 시 슬립 → 첫 요청 시 지연 가능
- PostgreSQL Free는 [Render 정책](https://render.com/docs/free#free-postgres)에 따라 제한·만료가 있을 수 있음
- DB 비밀번호는 `DATABASE_URL`에 포함되므로 GitHub에 `.env`를 올리지 마세요 (`server/.env`는 gitignore 처리됨)

---

## 관련 문서

- [`render.yaml`](../render.yaml) — Blueprint 원본
- [PRD.md](./PRD.md) — 앱 기능·로컬 실행
- [backend_PRD.md](./backend_PRD.md) — API·DB 상세
- [Render Infrastructure as Code](https://render.com/docs/infrastructure-as-code)
