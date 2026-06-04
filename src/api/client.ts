function getApiBase(): string {
  if (import.meta.env.VITE_API_BASE) {
    return import.meta.env.VITE_API_BASE.replace(/\/$/, '')
  }
  const apiUrl = import.meta.env.VITE_API_URL
  if (apiUrl) {
    return `${apiUrl.replace(/\/$/, '')}/api`
  }
  return '/api'
}

const API_BASE = getApiBase()

export type ApiError = Error & { isNetworkError?: boolean }

function createApiError(message: string, isNetworkError = false): ApiError {
  const err = new Error(message) as ApiError
  err.name = 'ApiError'
  err.isNetworkError = isNetworkError
  return err
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      ...init,
    })
  } catch {
    throw createApiError(
      '백엔드 서버에 연결할 수 없습니다. server 폴더에서 npm run dev 를 실행했는지 확인하세요.',
      true,
    )
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw createApiError((body as { error?: string }).error ?? '요청에 실패했습니다.')
  }

  return res.json() as Promise<T>
}

export type MenuOption = {
  id: string
  label: string
  price: number
}

export type Menu = {
  id: string
  name: string
  price: number
  description: string
  imageUrl: string
  options: MenuOption[]
  stock?: number
}

export type OrderStatus = '주문 접수' | '제조 중' | '제조 완료'

export type Order = {
  id: number
  createdAt: string
  menuText: string
  amount: number
  status: OrderStatus
}

export type OrderSummary = {
  total: number
  received: number
  making: number
  done: number
}

export type CreateOrderItem = {
  menuId: string
  quantity: number
  optionIds: string[]
}

export const api = {
  getMenus: () => request<Menu[]>('/menus'),
  getStocks: () => request<{ menuId: string; name: string; quantity: number }[]>('/stocks'),
  updateStock: (menuId: string, delta: number) =>
    request<{ menuId: string; quantity: number }>(`/stocks/${menuId}`, {
      method: 'PATCH',
      body: JSON.stringify({ delta }),
    }),
  getOrders: () => request<Order[]>('/orders'),
  getOrderSummary: () => request<OrderSummary>('/orders/summary'),
  createOrder: (items: CreateOrderItem[]) =>
    request<Order>('/orders', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  advanceOrderStatus: (orderId: number) =>
    request<Order>(`/orders/${orderId}/status`, { method: 'PATCH' }),
}
