import { useMemo, useState } from 'react'
import './App.css'

type Option = {
  id: 'shot' | 'syrup'
  label: string
  price: number
}

type Menu = {
  id: string
  name: string
  price: number
  description: string
  imageUrl: string
  options: Option[]
}

type CartItem = {
  id: string
  menuId: string
  name: string
  quantity: number
  unitPrice: number
  options: Option[]
}

type Screen = 'order' | 'admin'
type OrderStatus = '주문 접수' | '제조 중' | '제조 완료'

type Order = {
  id: number
  createdAt: string
  menuText: string
  amount: number
  status: OrderStatus
}

const menus: Menu[] = [
  {
    id: 'americano-ice',
    name: '아메리카노(ICE)',
    price: 4000,
    description: '시원하고 깔끔한 맛의 기본 커피',
    imageUrl:
      'https://images.pexels.com/photos/2615323/pexels-photo-2615323.jpeg?auto=compress&cs=tinysrgb&w=900',
    options: [
      { id: 'shot', label: '샷 추가', price: 500 },
      { id: 'syrup', label: '시럽 추가', price: 0 },
    ],
  },
  {
    id: 'americano-hot',
    name: '아메리카노(HOT)',
    price: 4000,
    description: '따뜻하고 깊은 향의 아메리카노',
    imageUrl:
      'https://images.pexels.com/photos/312418/pexels-photo-312418.jpeg?auto=compress&cs=tinysrgb&w=900',
    options: [
      { id: 'shot', label: '샷 추가', price: 500 },
      { id: 'syrup', label: '시럽 추가', price: 0 },
    ],
  },
  {
    id: 'latte',
    name: '카페라떼',
    price: 5000,
    description: '부드러운 우유 거품이 어우러진 커피',
    imageUrl:
      'https://images.pexels.com/photos/302899/pexels-photo-302899.jpeg?auto=compress&cs=tinysrgb&w=900',
    options: [
      { id: 'shot', label: '샷 추가', price: 500 },
      { id: 'syrup', label: '시럽 추가', price: 0 },
    ],
  },
]

const formatPrice = (price: number): string => `${price.toLocaleString('ko-KR')}원`
const formatDate = (date: Date): string => {
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = date.getHours().toString().padStart(2, '0')
  const minute = date.getMinutes().toString().padStart(2, '0')
  return `${month}월 ${day}일 ${hour}:${minute}`
}

function App() {
  const [screen, setScreen] = useState<Screen>('order')
  const [selectedOptions, setSelectedOptions] = useState<Record<string, Option['id'][]>>({})
  const [cartItems, setCartItems] = useState<CartItem[]>([])
  const [stock, setStock] = useState<Record<string, number>>({
    'americano-ice': 10,
    'americano-hot': 10,
    latte: 10,
  })
  const [orders, setOrders] = useState<Order[]>([
    {
      id: 1,
      createdAt: '7월 31일 13:00',
      menuText: '아메리카노(ICE) x 1',
      amount: 4000,
      status: '주문 접수',
    },
  ])

  const toggleOption = (menuId: string, optionId: Option['id']) => {
    setSelectedOptions((prev) => {
      const current = prev[menuId] ?? []
      const next = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId]

      return {
        ...prev,
        [menuId]: next,
      }
    })
  }

  const addToCart = (menu: Menu) => {
    const optionIds = selectedOptions[menu.id] ?? []
    const options = menu.options.filter((option) => optionIds.includes(option.id))
    const unitPrice = menu.price + options.reduce((sum, option) => sum + option.price, 0)
    const key = `${menu.id}:${optionIds.slice().sort().join(',')}`

    setCartItems((prev) => {
      const existing = prev.find((item) => item.id === key)
      if (existing) {
        return prev.map((item) =>
          item.id === key ? { ...item, quantity: item.quantity + 1 } : item,
        )
      }

      return [
        ...prev,
        {
          id: key,
          menuId: menu.id,
          name: menu.name,
          quantity: 1,
          unitPrice,
          options,
        },
      ]
    })
  }

  const totalPrice = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cartItems],
  )

  const placeOrder = () => {
    if (cartItems.length === 0) return

    const menuText = cartItems
      .map((item) => {
        const optionText =
          item.options.length > 0 ? `(${item.options.map((option) => option.label).join(', ')})` : ''
        return `${item.name}${optionText} x ${item.quantity}`
      })
      .join(', ')

    const newOrder: Order = {
      id: Date.now(),
      createdAt: formatDate(new Date()),
      menuText,
      amount: totalPrice,
      status: '주문 접수',
    }

    setOrders((prev) => [newOrder, ...prev])
    setCartItems([])
    setScreen('admin')
  }

  const updateStock = (menuId: string, diff: number) => {
    setStock((prev) => ({
      ...prev,
      [menuId]: Math.max((prev[menuId] ?? 0) + diff, 0),
    }))
  }

  const cycleOrderStatus = (orderId: number) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order
        if (order.status === '주문 접수') return { ...order, status: '제조 중' }
        if (order.status === '제조 중') return { ...order, status: '제조 완료' }
        return order
      }),
    )
  }

  const statusCounts = useMemo(
    () => ({
      total: orders.length,
      received: orders.filter((order) => order.status === '주문 접수').length,
      making: orders.filter((order) => order.status === '제조 중').length,
      done: orders.filter((order) => order.status === '제조 완료').length,
    }),
    [orders],
  )

  return (
    <main className="order-page">
      <header className="top-nav">
        <h1 className="brand">COZY</h1>
        <nav className="tabs" aria-label="메뉴 탭">
          <button
            type="button"
            className={`tab ${screen === 'order' ? 'tab-active' : ''}`}
            onClick={() => setScreen('order')}
          >
            주문하기
          </button>
          <button
            type="button"
            className={`tab ${screen === 'admin' ? 'tab-active' : ''}`}
            onClick={() => setScreen('admin')}
          >
            관리자
          </button>
        </nav>
      </header>

      {screen === 'order' ? (
        <>
          <section className="menu-grid" aria-label="커피 메뉴">
            {menus.map((menu) => {
              const checkedOptions = selectedOptions[menu.id] ?? []

              return (
                <article key={menu.id} className="menu-card">
                  <div className="menu-image" aria-hidden="true">
                    <img src={menu.imageUrl} alt={menu.name} loading="lazy" />
                  </div>
                  <h2>{menu.name}</h2>
                  <p className="price">{formatPrice(menu.price)}</p>
                  <p className="description">{menu.description}</p>

                  <ul className="option-list">
                    {menu.options.map((option) => (
                      <li key={option.id}>
                        <label>
                          <input
                            type="checkbox"
                            checked={checkedOptions.includes(option.id)}
                            onChange={() => toggleOption(menu.id, option.id)}
                          />
                          <span>
                            {option.label} (+{formatPrice(option.price)})
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>

                  <button type="button" className="add-button" onClick={() => addToCart(menu)}>
                    담기
                  </button>
                </article>
              )
            })}
          </section>

          <section className="cart-box" aria-label="장바구니">
            <h2>장바구니</h2>
            <div className="cart-content">
              <ul className="cart-list">
                {cartItems.length === 0 && <li className="cart-empty">선택한 메뉴가 없습니다.</li>}
                {cartItems.map((item) => {
                  const optionText =
                    item.options.length > 0
                      ? `(${item.options.map((option) => option.label).join(', ')})`
                      : ''

                  return (
                    <li key={item.id} className="cart-item">
                      <span className="cart-menu">
                        {item.name} {optionText}
                      </span>
                      <span className="cart-qty">x {item.quantity}</span>
                      <span className="cart-price">{formatPrice(item.unitPrice * item.quantity)}</span>
                    </li>
                  )
                })}
              </ul>

              <div className="cart-summary">
                <p>
                  총 금액 <strong>{formatPrice(totalPrice)}</strong>
                </p>
                <button type="button" className="order-button" disabled={cartItems.length === 0} onClick={placeOrder}>
                  주문하기
                </button>
              </div>
            </div>
          </section>
        </>
      ) : (
        <section className="admin-page">
          <article className="admin-box">
            <h2>관리자 대시보드</h2>
            <p className="admin-summary">
              총 주문 {statusCounts.total} / 주문 접수 {statusCounts.received} / 제조 중 {statusCounts.making} /
              제조 완료 {statusCounts.done}
            </p>
          </article>

          <article className="admin-box">
            <h2>재고 현황</h2>
            <div className="stock-grid">
              {menus.map((menu) => (
                <div key={menu.id} className="stock-card">
                  <p className="stock-name">{menu.name}</p>
                  <p className="stock-count">{stock[menu.id] ?? 0}개</p>
                  <div className="stock-controls">
                    <button type="button" onClick={() => updateStock(menu.id, 1)}>
                      +
                    </button>
                    <button type="button" onClick={() => updateStock(menu.id, -1)}>
                      -
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="admin-box">
            <h2>주문 현황</h2>
            <ul className="order-status-list">
              {orders.map((order) => (
                <li key={order.id} className="order-status-item">
                  <span className="order-time">{order.createdAt}</span>
                  <span className="order-menu">{order.menuText}</span>
                  <span className="order-amount">{formatPrice(order.amount)}</span>
                  <button
                    type="button"
                    className="order-state-button"
                    onClick={() => cycleOrderStatus(order.id)}
                    disabled={order.status === '제조 완료'}
                  >
                    {order.status}
                  </button>
                </li>
              ))}
            </ul>
          </article>
        </section>
      )}
    </main>
  )
}

export default App
