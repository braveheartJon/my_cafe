export type OrderStatus = '주문 접수' | '제조 중' | '제조 완료'

export const ORDER_STATUSES: OrderStatus[] = ['주문 접수', '제조 중', '제조 완료']

export function formatOrderDate(date: Date): string {
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = date.getHours().toString().padStart(2, '0')
  const minute = date.getMinutes().toString().padStart(2, '0')
  return `${month}월 ${day}일 ${hour}:${minute}`
}

export function nextStatus(current: OrderStatus): OrderStatus | null {
  if (current === '주문 접수') return '제조 중'
  if (current === '제조 중') return '제조 완료'
  return null
}
