import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountService, AccountUser } from './service'
import { createAccountStore, resumeAccount } from './store'

const saved = new Map<string, string>()
const ADA: AccountUser = { id: 'u1', email: 'ada@example.org', verified: true }

/** A stand-in for Firebase: `emit` plays the saved session being read, or a sign-in or out. */
function fakeService() {
  let listener: ((user: AccountUser | null) => void) | null = null
  let failer: ((error: unknown) => void) | null = null
  const service: AccountService = {
    watch: vi.fn((onChange, onError) => {
      listener = onChange
      failer = onError
      return () => {
        listener = null
      }
    }),
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    sendVerification: vi.fn(),
    checkVerified: vi.fn(),
    sendPasswordReset: vi.fn(),
    deleteAccount: vi.fn(),
    data: vi.fn(),
  }
  return {
    service,
    emit: (user: AccountUser | null) => listener?.(user),
    fail: (error: unknown) => failer?.(error),
  }
}

/** Lets the store's promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  saved.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('the account store', () => {
  it('says accounts are unavailable where no project is set up, and never loads one', () => {
    const store = createAccountStore(null)
    store.getState().start()
    expect(store.getState().status).toEqual({ kind: 'unavailable' })
  })

  it('loads the service once and follows who is signed in', async () => {
    const fake = fakeService()
    const load = vi.fn(async () => fake.service)
    const store = createAccountStore(load)
    expect(store.getState().status.kind).toBe('idle')

    store.getState().start()
    store.getState().start() // a second press while loading changes nothing
    expect(store.getState().status.kind).toBe('loading')
    await settle()
    expect(load).toHaveBeenCalledOnce()

    fake.emit(ADA)
    expect(store.getState().status).toMatchObject({ kind: 'signed-in', user: ADA })
    fake.emit(null)
    expect(store.getState().status.kind).toBe('signed-out')
  })

  it('downloads the sign-in code afresh after a failed download, so Try again works', async () => {
    const fake = fakeService()
    const load = vi
      .fn<() => Promise<AccountService>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
      .mockResolvedValueOnce(fake.service)
    const store = createAccountStore(load)

    store.getState().start()
    await settle()
    expect(store.getState().status.kind).toBe('failed')

    store.getState().start()
    await settle()
    fake.emit(null)
    expect(load).toHaveBeenCalledTimes(2)
    expect(store.getState().status.kind).toBe('signed-out')
  })

  it('watches the session again after it failed, without setting up the service twice', async () => {
    const fake = fakeService()
    const load = vi.fn(async () => fake.service)
    const store = createAccountStore(load)
    store.getState().start()
    await settle()
    fake.fail(new Error('IndexedDB is blocked'))
    expect(store.getState().status.kind).toBe('failed')

    store.getState().start()
    await settle()
    fake.emit(ADA)
    expect(load).toHaveBeenCalledOnce()
    expect(fake.service.watch).toHaveBeenCalledTimes(2)
    expect(store.getState().status.kind).toBe('signed-in')
  })
})

describe('restoring a session on start-up', () => {
  it('loads the sign-in code only for someone who was signed in on this device', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('window', {}) // no requestIdleCallback: runs once start-up is over
    const fake = fakeService()
    const load = vi.fn(async () => fake.service)
    const store = createAccountStore(load)

    resumeAccount(store)
    vi.runAllTimers()
    expect(load).not.toHaveBeenCalled()

    store.getState().start()
    await vi.runAllTimersAsync()
    fake.emit(ADA) // remembered as signed in

    const next = createAccountStore(load)
    resumeAccount(next)
    vi.runAllTimers()
    expect(next.getState().status.kind).toBe('loading')
  })
})
