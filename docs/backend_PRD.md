# 백엔드 PRD (COZY 커피 주문 앱)

## 1. 개요

| 항목 | 내용 |
|------|------|
| 위치 | [server/](../server/) |
| 런타임 | Node.js + Express + TypeScript (`tsx`) |
| DB | PostgreSQL, 데이터베이스명 `my_cafe` |
| 포트 | `3001` (환경 변수 `PORT`) |
| CORS | 전체 허용 (개발용) |

프론트엔드는 개발 시 Vite 프록시(`/api` → `http://localhost:3001`)로 호출한다.

---

## 2. 환경 변수

`server/.env` (Git 제외, [`.env.example`](../server/.env.example) 참고):

```env
DATABASE_URL=postgresql://postgres:1234@localhost:5432/my_cafe
PORT=3001
```

---

## 3. 디렉터리 구조

```
server/
├── src/
│   ├── index.ts          # Express 앱, 라우트 마운트
│   ├── db.ts             # pg Pool
│   ├── utils.ts          # 날짜 포맷, 상태 전이
│   └── routes/
│       ├── menus.ts
│       ├── orders.ts
│       └── stocks.ts
├── sql/
│   ├── schema.sql
│   └── seed.sql
├── scripts/init-db.ts    # DB 생성 + schema + seed
└── package.json
```

---

## 4. 데이터베이스 스키마

### 4.1 테이블

| 테이블 | PK | 설명 |
|--------|-----|------|
| `menus` | `id` (text) | 메뉴: name, price, description, image_url |
| `menu_options` | (menu_id, id) | 옵션: label, extra_price |
| `stocks` | menu_id | 재고 quantity (>= 0) |
| `orders` | id (serial) | 주문: ordered_at, total_amount, status |
| `order_items` | id (serial) | 상세: order_id, menu_id, quantity, unit_price |
| `order_item_options` | (order_item_id, option_id) | 선택 옵션 |

### 4.2 주문 상태

`orders.status` CHECK 제약:

- `주문 접수` (기본값)
- `제조 중`
- `제조 완료`

상태는 `PATCH /orders/:id/status` 한 번 호출 시 한 단계만 진행한다. `제조 완료` 이후 변경 불가.

### 4.3 초기화

```bash
cd server
npm run db:init
```

- `my_cafe` DB 없으면 생성
- `schema.sql` 실행 (기존 테이블 DROP 후 재생성)
- `seed.sql` 실행 (메뉴 3종, 옵션, 재고 각 10)

---

## 5. REST API

베이스 URL: `http://localhost:3001/api`

### 5.1 엔드포인트 목록

| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET | `/health` | `{ "ok": true }` |
| GET | `/menus` | 메뉴 + 옵션 + 재고 |
| GET | `/stocks` | 재고 목록 (메뉴명 포함) |
| PATCH | `/stocks/:menuId` | 재고 증감 |
| GET | `/orders/summary` | 대시보드 집계 |
| GET | `/orders` | 주문 목록 (최신순) |
| POST | `/orders` | 주문 생성 + **재고 차감** |
| PATCH | `/orders/:id/status` | 주문 상태 1단계 진행 |

### 5.2 `GET /menus`

응답 예시 (배열):

```json
[
  {
    "id": "americano-ice",
    "name": "아메리카노(ICE)",
    "price": 4000,
    "description": "시원하고 깔끔한 맛의 기본 커피",
    "imageUrl": "https://...",
    "options": [
      { "id": "shot", "label": "샷 추가", "price": 500 },
      { "id": "syrup", "label": "시럽 추가", "price": 0 }
    ],
    "stock": 10
  }
]
```

### 5.3 `PATCH /stocks/:menuId`

요청:

```json
{ "delta": 1 }
```

또는 `{ "delta": -1 }`. 결과 quantity는 0 미만으로 내려가지 않음 (`GREATEST`).

응답: `{ "menuId": "latte", "quantity": 9 }`

### 5.4 `GET /orders/summary`

응답:

```json
{
  "total": 5,
  "received": 2,
  "making": 1,
  "done": 2
}
```

### 5.5 `POST /orders`

요청:

```json
{
  "items": [
    {
      "menuId": "americano-ice",
      "quantity": 2,
      "optionIds": ["shot"]
    }
  ]
}
```

**처리 순서 (트랜잭션)**

1. 각 항목의 메뉴·옵션 존재 여부 및 가격 검증
2. `unit_price` = 메뉴 가격 + 선택 옵션 `extra_price` 합
3. `total_amount` = Σ (`unit_price` × `quantity`)
4. 메뉴별 주문 수량 합산 후 `stocks` 행 `FOR UPDATE`로 재고 확인
5. 재고 부족 시 롤백 → `400` `재고가 부족합니다.`
6. `orders`, `order_items`, `order_item_options` INSERT
7. 메뉴별 `stocks.quantity` 차감
8. COMMIT

응답 (`201`):

```json
{
  "id": 1,
  "createdAt": "6월 4일 10:30",
  "menuText": "아메리카노(ICE)(샷 추가) x 2",
  "amount": 9000,
  "status": "주문 접수"
}
```

`menuText`는 관리자 화면 표시용으로 서버에서 조합한다.

### 5.6 `PATCH /orders/:id/status`

- `주문 접수` → `제조 중` → `제조 완료`
- 이미 `제조 완료`면 `400` `이미 제조 완료된 주문입니다.`
- 재고는 상태 변경 시 추가로 바뀌지 않음 (주문 생성 시에만 차감)

---

## 6. 에러 응답

형식: `{ "error": "메시지" }`

| HTTP | 상황 | 메시지 예 |
|------|------|-----------|
| 400 | 잘못된 요청 본문 | 주문 항목이 필요합니다. |
| 400 | 재고 부족 | 재고가 부족합니다. |
| 400 | 완료된 주문 상태 변경 | 이미 제조 완료된 주문입니다. |
| 404 | 리소스 없음 | 주문을 찾을 수 없습니다. |
| 500 | 서버/DB 오류 | (각 라우트별 한글 메시지) |

---

## 7. 비즈니스 규칙 정리

| 규칙 | 구현 위치 |
|------|-----------|
| 주문 금액 = (메뉴가 + 옵션 추가금) × 수량 | `orders.ts` POST |
| 재고는 메뉴 ID 단위 | `stocks.menu_id` |
| 주문 시 재고 일괄 차감 | `orders.ts` POST (트랜잭션) |
| 관리자 +/- 는 수동 보정 | `stocks.ts` PATCH |
| 메뉴 CRUD UI 없음 | 시드만, API는 GET |

---

## 8. 실행

```bash
cd server
npm install
npm run db:init   # 최초 1회
npm run dev       # :3001, tsx watch
```

프론트와 동시 실행 (루트):

```bash
npm run dev:all
```

---

## 9. 구현 상태

| 항목 | 상태 |
|------|------|
| 스키마·시드 | 완료 |
| 메뉴/재고/주문 API | 완료 |
| 주문 트랜잭션·재고 차감 | 완료 |
| 주문 상태 전이 | 완료 |
| 메뉴 생성/수정/삭제 API | 미구현 (시드 고정) |
| 주문 삭제 API | 미구현 |
