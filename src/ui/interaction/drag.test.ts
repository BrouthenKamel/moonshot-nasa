import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * trackDrag listens on window; the unit tests run in node, so a bare EventTarget stands in for it.
 * Phones: a finger lifts a card by holding first; moving first is a scroll and must not lift it.
 */
const fakeWindow = new EventTarget() as EventTarget & { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout; matchMedia?: unknown }

function pointer(type: string, init: { pointerId?: number; x: number; y: number }) {
  return Object.assign(new Event(type), { pointerId: init.pointerId ?? 1, clientX: init.x, clientY: init.y })
}

const payload = { field: 'ride', value: 'gto', label: 'GTO Rideshare' } as const

describe('trackDrag', () => {
  let trackDrag: typeof import('./drag').trackDrag

  beforeEach(async () => {
    vi.useFakeTimers()
    fakeWindow.setTimeout = globalThis.setTimeout
    fakeWindow.clearTimeout = globalThis.clearTimeout
    vi.stubGlobal('window', fakeWindow)
    vi.resetModules()
    // a fresh module per test: it registers its click suppressor on the window that exists at import
    trackDrag = (await import('./drag')).trackDrag
  })
  afterEach(async () => {
    ;(await import('./dragStore')).useDragStore.getState().cancel()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  const press = (pointerType: 'mouse' | 'touch' | 'pen') =>
    trackDrag(payload, { clientX: 100, clientY: 100, pointerId: 1, pointerType, target: null })

  it('a mouse lifts the card once it has moved a few pixels', async () => {
    const store = (await import('./dragStore')).useDragStore
    press('mouse')
    fakeWindow.dispatchEvent(pointer('pointermove', { x: 102, y: 100 }))
    expect(store.getState().held).toBeNull()
    fakeWindow.dispatchEvent(pointer('pointermove', { x: 110, y: 100 }))
    expect(store.getState().held?.label).toBe('GTO Rideshare')
    fakeWindow.dispatchEvent(pointer('pointercancel', { x: 110, y: 100 }))
  })

  it('a finger that swipes at once is scrolling: nothing is lifted, even after the hold time', async () => {
    const store = (await import('./dragStore')).useDragStore
    press('touch')
    vi.advanceTimersByTime(100)
    fakeWindow.dispatchEvent(pointer('pointermove', { x: 100, y: 130 }))
    vi.advanceTimersByTime(1000)
    expect(store.getState().held).toBeNull()
  })

  it('a finger that holds still lifts the card, and then follows it', async () => {
    const store = (await import('./dragStore')).useDragStore
    press('touch')
    vi.advanceTimersByTime(200)
    expect(store.getState().held).toBeNull()
    vi.advanceTimersByTime(200)
    expect(store.getState().held?.label).toBe('GTO Rideshare')
    fakeWindow.dispatchEvent(pointer('pointermove', { x: 100, y: 40 }))
    fakeWindow.dispatchEvent(pointer('pointerup', { x: 100, y: 40 }))
    expect(store.getState().held).toBeNull()
  })

  it('a tap lifts nothing and leaves no timer behind', async () => {
    const store = (await import('./dragStore')).useDragStore
    press('touch')
    vi.advanceTimersByTime(80)
    fakeWindow.dispatchEvent(pointer('pointerup', { x: 100, y: 100 }))
    vi.advanceTimersByTime(1000)
    expect(store.getState().held).toBeNull()
  })

  it('the page may not scroll while a finger carries a card', async () => {
    press('touch')
    vi.advanceTimersByTime(400)
    const move = Object.assign(new Event('touchmove', { cancelable: true }))
    fakeWindow.dispatchEvent(move)
    expect(move.defaultPrevented).toBe(true)
    fakeWindow.dispatchEvent(pointer('pointerup', { x: 100, y: 100 }))
    const after = new Event('touchmove', { cancelable: true })
    fakeWindow.dispatchEvent(after)
    expect(after.defaultPrevented).toBe(false)
  })
})
