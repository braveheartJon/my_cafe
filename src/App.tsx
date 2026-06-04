import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, type Menu, type MenuOption, type Order, type OrderSummary } from './api/client'
import './App.css'

type CartItem = {
  id: string
  menuId: string
  name: string
  quantity: number
  unitPrice: number
  options: MenuOption[]
}

type Screen = 'order' | 'admin'

const formatPrice = (price: number): string => `${price.toLocaleString('ko-KR')}원`

function App() {
  const [screen, setScreen] = useState<Screen>('order')
  const [menus, setMenus] = useState<Menu[]>([])
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({})
  const [menuQuantities, setMenuQuantities] = useState<Record<string, number>>({})
  const [cartItems, setCartItems] = useState<CartItem[]>([])
  const [stock, setStock] = useState<Record<string, number>>({})
  const [orders, setOrders] = useState<Order[]>([])
  const [summary, setSummary] = useState<OrderSummary>({ total: 0, received: 0, making: 0, done: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadMenus = useCallback(async () => {
    const data = await api.getMenus()
    setMenus(data)
    setStock(Object.fromEntries(data.map((m) => [m.id, m.stock ?? 0])))
  }, [])

  const loadAdminData = useCallback(async () => {
    const [ordersData, summaryData, stocksData] = await Promise.all([
      api.getOrders(),
      api.getOrderSummary(),
      api.getStocks(),
    ])
    setOrders(ordersData)
    setSummary(summaryData)
    setStock(Object.fromEntries(stocksData.map((s) => [s.menuId, s.quantity])))
  }, [])

  const refresh = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      await loadMenus()
      if (screen === 'admin') {
        await loadAdminData()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '데이터를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [loadMenus, loadAdminData, screen])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    if (screen !== 'admin' || loading) return
    loadAdminData().catch((err) => {
      setError(err instanceof Error ? err.message : '관리자 데이터를 불러오지 못했습니다.')
    })
  }, [screen, loadAdminData, loading])

  const getMenuQuantity = (menuId: string) => menuQuantities[menuId] ?? 1

  const setMenuQuantity = (menuId: string, quantity: number, maxStock: number) => {
    const max = Math.max(maxStock, 1)
    const next = Math.min(Math.max(quantity, 1), max)
    setMenuQuantities((prev) => ({ ...prev, [menuId]: next }))
  }

  const toggleOption = (menuId: string, optionId: string) => {
    setSelectedOptions((prev) => {
      const current = prev[menuId] ?? []
      const next = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId]
      return { ...prev, [menuId]: next }
    })
  }

  const addToCart = (menu: Menu) => {
    const available = getAvailableForMenu(menu.id)
    const qty = getMenuQuantity(menu.id)

    if (available < qty) {
      setError(`재고가 부족합니다. (담을 수 있는 수량: ${available}개)`)
      return
    }

    const optionIds = selectedOptions[menu.id] ?? []
    const options = menu.options.filter((option) => optionIds.includes(option.id))
    const unitPrice = menu.price + options.reduce((sum, option) => sum + option.price, 0)
    const key = `${menu.id}:${optionIds.slice().sort().join(',')}`

    setError(null)
    setCartItems((prev) => {
      const existing = prev.find((item) => item.id === key)
      if (existing) {
        const newQty = existing.quantity + qty
        const totalStock = stock[menu.id] ?? menu.stock ?? 0
        const otherInCart =
          (cartQtyByMenu[menu.id] ?? 0) - existing.quantity
        if (otherInCart + newQty > totalStock) {
          setError(`장바구니 수량이 재고를 초과합니다. (담을 수 있는 수량: ${available}개)`)
          return prev
        }
        return prev.map((item) =>
          item.id === key ? { ...item, quantity: newQty } : item,
        )
      }
      return [
        ...prev,
        { id: key, menuId: menu.id, name: menu.name, quantity: qty, unitPrice, options },
      ]
    })
    setMenuQuantities((prev) => ({ ...prev, [menu.id]: 1 }))
  }

  const cartQtyByMenu = useMemo(() => {
    const map: Record<string, number> = {}
    for (const item of cartItems) {
      map[item.menuId] = (map[item.menuId] ?? 0) + item.quantity
    }
    return map
  }, [cartItems])

  const getAvailableForMenu = (menuId: string) => {
    const total = stock[menuId] ?? menus.find((m) => m.id === menuId)?.stock ?? 0
    const inCart = cartQtyByMenu[menuId] ?? 0
    return Math.max(total - inCart, 0)
  }

  const totalPrice = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cartItems],
  )

  const placeOrder = async () => {
    if (cartItems.length === 0) return
    try {
      setError(null)
      await api.createOrder(
        cartItems.map((item) => ({
          menuId: item.menuId,
          quantity: item.quantity,
          optionIds: item.options.map((o) => o.id),
        })),
      )
      setCartItems([])
      setScreen('admin')
      await Promise.all([loadMenus(), loadAdminData()])
    } catch (err) {
      setError(err instanceof Error ? err.message : '주문에 실패했습니다.')
    }
  }

  const updateStock = async (menuId: string, diff: number) => {
    try {
      setError(null)
      const updated = await api.updateStock(menuId, diff)
      setStock((prev) => ({ ...prev, [menuId]: updated.quantity }))
    } catch (err) {
      setError(err instanceof Error ? err.message : '재고 수정에 실패했습니다.')
    }
  }

  const cycleOrderStatus = async (orderId: number) => {
    try {
      setError(null)
      const updated = await api.advanceOrderStatus(orderId)
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)))
      const summaryData = await api.getOrderSummary()
      setSummary(summaryData)
    } catch (err) {
      setError(err instanceof Error ? err.message : '주문 상태 변경에 실패했습니다.')
    }
  }

  if (loading) {
    return (
      <main className="order-page">
        <p className="app-message">로딩 중...</p>
      </main>
    )
  }

  if (error && menus.length === 0) {
    return (
      <main className="order-page">
        <p className="app-message app-error">{error}</p>
        <p className="app-message">
          백엔드: <code>cd server</code> 후 <code>npm run dev</code> (포트 3001)
          <br />
          한 번에 실행: 루트에서 <code>npm run dev:all</code>
        </p>
        <button type="button" className="retry-button" onClick={() => refresh()}>
          다시 시도
        </button>
      </main>
    )
  }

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

      {error && <p className="app-message app-error">{error}</p>}

      {screen === 'order' ? (
        <>
          <section className="menu-grid" aria-label="커피 메뉴">
            {menus.map((menu) => {
              const checkedOptions = selectedOptions[menu.id] ?? []
              const totalStock = stock[menu.id] ?? menu.stock ?? 0
              const available = getAvailableForMenu(menu.id)
              const qty = Math.min(getMenuQuantity(menu.id), Math.max(available, 1))
              const canAdd = available >= qty && available > 0

              return (
                <article key={menu.id} className="menu-card">
                  <div className="menu-image" aria-hidden="true">
                    <img src={menu.imageUrl} alt={menu.name} loading="lazy" />
                  </div>
                  <h2>{menu.name}</h2>
                  <p className="price">{formatPrice(menu.price)}</p>
                  <p className="description">{menu.description}</p>
                  <p className="menu-stock">
                    재고 {totalStock}개{available < totalStock ? ` (담기 가능 ${available}개)` : ''}
                  </p>

                  <div className="quantity-row">
                    <span className="quantity-label">수량</span>
                    <div className="quantity-controls">
                      <button
                        type="button"
                        aria-label="수량 감소"
                        disabled={qty <= 1}
                        onClick={() => setMenuQuantity(menu.id, qty - 1, available)}
                      >
                        -
                      </button>
                      <span className="quantity-value">{qty}</span>
                      <button
                        type="button"
                        aria-label="수량 증가"
                        disabled={qty >= available}
                        onClick={() => setMenuQuantity(menu.id, qty + 1, available)}
                      >
                        +
                      </button>
                    </div>
                  </div>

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

                  <button
                    type="button"
                    className="add-button"
                    disabled={!canAdd}
                    onClick={() => addToCart(menu)}
                  >
                    {available === 0 ? '품절' : '담기'}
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
              총 주문 {summary.total} / 주문 접수 {summary.received} / 제조 중 {summary.making} / 제조 완료{' '}
              {summary.done}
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
              {orders.length === 0 && <li className="cart-empty">주문이 없습니다.</li>}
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
