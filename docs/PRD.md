# 커피 주문 앱 PRD (COZY)

## 1. 프로젝트 개요

### 1.1 프로젝트 명
커피 주문 앱 (COZY)

### 1.2 프로젝트 목적
사용자가 커피 메뉴를 주문하고, 관리자가 재고와 주문 상태를 관리할 수 있는 **학습용 풀스택 웹 앱**이다. 프론트엔드와 백엔드를 분리하고, PostgreSQL에 데이터를 영구 저장한다.

### 1.3 개발 범위 (완료)
| 영역 | 내용 |
|------|------|
| 주문하기 | 메뉴·옵션·수량 선택, 장바구니, 주문 API 연동 |
| 관리자 | 대시보드, 재고 수동 조절, 주문 상태 관리 |
| 백엔드 | Express REST API, PostgreSQL CRUD |
| 연동 | Vite 프록시, `src/api/client.ts` |

### 1.4 제외 범위
- 사용자 인증·권한
- 결제·영수증
- 메뉴 관리 UI (메뉴는 DB 시드로 고정)

---

## 2. 기술 스택

| 구분 | 기술 |
|------|------|
| 프론트엔드 | HTML, CSS, React 19, TypeScript, Vite (프로젝트 루트) |
| 백엔드 | Node.js, Express, TypeScript ([server/](../server/)) |
| DB | PostgreSQL (`my_cafe`) |
| 통신 | REST JSON, 개발 시 Vite `/api` → `:3001` 프록시 |

---

## 3. 프로젝트 구조

```
my_cafe/
├── src/                 # 프론트 (React)
│   ├── App.tsx          # 주문/관리자 단일 페이지
│   ├── App.css
│   └── api/client.ts    # API 클라이언트
├── server/              # 백엔드 (Express)
│   ├── src/routes/      # menus, orders, stocks
│   ├── sql/             # schema.sql, seed.sql
│   └── scripts/init-db.ts
├── docs/
│   ├── PRD.md           # 본 문서
│   ├── backend_PRD.md   # API·DB 상세
│   ├── order.png        # 주문 화면 와이어프레임
│   └── admin.png        # 관리자 화면 와이어프레임
├── vite.config.ts       # /api 프록시
└── package.json         # dev:all 등 스크립트
```

---

## 4. 화면 및 기능 요구사항

### 4.1 공통
- 상단 브랜드 **COZY**, 탭: `주문하기` | `관리자`
- 백엔드 미연결 시 안내 메시지 및 **다시 시도** 버튼
- API 오류 시 화면 상단에 에러 메시지 표시

### 4.2 주문하기 (`docs/order.png`)

| 기능 | 설명 | 구현 |
|------|------|------|
| 메뉴 목록 | API `GET /menus` 로드 | O |
| 메뉴 카드 | 이름, 가격, 설명, **이미지** | O |
| 옵션 | 샷 추가 (+500원), 시럽 추가 (+0원) 체크박스 | O |
| 수량 | 메뉴 카드별 **+ / -** 로 1~재고 상한 | O |
| 재고 표시 | `재고 N개`, 장바구니 반영 시 `담기 가능 M개` | O |
| 담기 | 선택 수량만큼 장바구니 추가 (동일 메뉴·옵션은 수량 합산) | O |
| 품절 | 재고 0 또는 담기 가능 수량 부족 시 버튼 비활성 (`품절`) | O |
| 장바구니 | 항목, 옵션, 수량, 금액, **총 금액** | O |
| 주문하기 | `POST /orders` 후 장바구니 비우고 **관리자** 탭 이동 | O |

**장바구니·재고 규칙**
- 재고는 **메뉴 단위** (옵션 조합과 무관)
- 장바구니에 담긴 수량을 제외한 만큼만 추가 담기 가능
- 주문 시 서버에서 재고 차감 및 부족 시 거부

### 4.3 관리자 (`docs/admin.png`)

| 기능 | 설명 | 구현 |
|------|------|------|
| 대시보드 | 총 주문 / 주문 접수 / 제조 중 / 제조 완료 (`GET /orders/summary`) | O |
| 재고 현황 | 메뉴별 수량, `+` / `-` (`PATCH /stocks/:menuId`) | O |
| 주문 현황 | 시간, 메뉴 요약 문구, 금액, 상태 버튼 | O |
| 상태 변경 | `주문 접수` → `제조 중` → `제조 완료` (완료 후 버튼 비활성) | O |
| 주문 연동 재고 | **주문 생성 시 해당 메뉴 재고 자동 차감** | O |

---

## 5. 초기 데이터 (시드)

| 메뉴 ID | 이름 | 가격 | 초기 재고 |
|---------|------|------|-----------|
| `americano-ice` | 아메리카노(ICE) | 4,000원 | 10 |
| `americano-hot` | 아메리카노(HOT) | 4,000원 | 10 |
| `latte` | 카페라떼 | 5,000원 | 10 |

공통 옵션: `shot` (샷 추가 +500원), `syrup` (시럽 추가 +0원)

---

## 6. 데이터 모델 (요약)

| 엔티티 | 주요 필드 |
|--------|-----------|
| Menu | id, name, price, description, imageUrl |
| MenuOption | menuId, id, label, extraPrice |
| Stock | menuId, quantity |
| Order | id, orderedAt, totalAmount, status |
| OrderItem | orderId, menuId, quantity, unitPrice |
| OrderItemOption | orderItemId, optionId |

ER·API·트랜잭션 상세: [backend_PRD.md](backend_PRD.md)

---

## 7. API 연동 (프론트)

| 화면 동작 | API |
|-----------|-----|
| 앱 로드 | `GET /menus` |
| 주문하기 | `POST /orders` |
| 관리자 진입 | `GET /orders`, `GET /orders/summary`, `GET /stocks` |
| 재고 +/- | `PATCH /stocks/:menuId` |
| 상태 버튼 | `PATCH /orders/:id/status` |

클라이언트: [`src/api/client.ts`](../src/api/client.ts)

---

## 8. 실행 방법

### 사전 요구
- Node.js
- PostgreSQL (예: 사용자 `postgres`, 비밀번호 `server/.env` 참고)

### DB 초기화 (최초 1회)

```bash
cd server
npm install
npm run db:init
```

### 개발 서버 (권장: 한 번에 실행)

```bash
# 프로젝트 루트
npm install
npm run dev:all
```

| 서비스 | URL |
|--------|-----|
| 프론트 | http://localhost:5173 |
| API | http://localhost:3001/api |

### 개별 실행

```bash
# 터미널 1 - 백엔드
cd server && npm run dev

# 터미널 2 - 프론트
npm run dev
```

### 프로덕션 빌드 (프론트)

```bash
npm run build
npm run preview
```

배포 시 API 주소는 환경 변수 `VITE_API_BASE`로 지정 가능.

---

## 9. 구현 상태

**기준일: 2026-06-04**

| 항목 | 상태 |
|------|------|
| 주문 UI (와이어프레임 기준) | 완료 |
| 관리자 UI (와이어프레임 기준) | 완료 |
| 메뉴 이미지 | 완료 |
| 메뉴 수량 선택 | 완료 |
| 프론트 ↔ 백엔드 API 연동 | 완료 |
| 주문 시 재고 자동 차감 | 완료 |
| PostgreSQL 영구 저장 | 완료 |
| 인증/결제 | 미구현 (의도적 제외) |

---

## 10. 참고 문서

- [backend_PRD.md](backend_PRD.md) — REST API, 스키마, 에러 코드, 주문·재고 로직
- [render-deploy.md](render-deploy.md) — Render 클라우드 배포 단계별 가이드
- [order.png](order.png) — 주문 화면 와이어프레임
- [admin.png](admin.png) — 관리자 화면 와이어프레임
