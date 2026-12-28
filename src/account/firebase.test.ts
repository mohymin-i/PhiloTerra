/**
 * Signing up, confirming an address and deleting an account, on Firebase's
 * emulators. Skipped unless they are running (see rules.test.ts).
 */
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite'
import { getApp } from 'firebase/app'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import rules from '../../firestore.rules?raw'
import { article } from './fakeData'
import { connectFirebase } from './firebase'
import type { AccountUser } from './service'

const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
  .process
const AUTH = env.FIREBASE_AUTH_EMULATOR_HOST
const STORE = env.FIRESTORE_EMULATOR_HOST
const PROJECT = 'demo-philoterra'

// The emulator in place of Google's servers, and no browser storage to keep the session in.
vi.mock('firebase/auth', async (original) => {
  const auth = await original<typeof import('firebase/auth')>()
  return {
    ...auth,
    initializeAuth: (app: Parameters<typeof auth.initializeAuth>[0]) => {
      const made = auth.initializeAuth(app, { persistence: auth.inMemoryPersistence })
      auth.connectAuthEmulator(made, `http://${AUTH}`, { disableWarnings: true })
      return made
    },
  }
})

interface Mail {
  email: string
  requestType: 'VERIFY_EMAIL' | 'PASSWORD_RESET'
  oobLink: string
}
async function mails(email: string): Promise<Mail[]> {
  const res = await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/oobCodes`)
  const { oobCodes } = (await res.json()) as { oobCodes: Mail[] }
  return oobCodes.filter((m) => m.email === email)
}

describe.skipIf(!AUTH || !STORE)('accounts on Firebase', () => {
  beforeAll(async () => {
    const files = [{ name: 'firestore.rules', content: rules }]
    const url = `http://${STORE}/emulator/v1/projects/${PROJECT}:securityRules`
    await fetch(url, { method: 'PUT', body: JSON.stringify({ rules: { files } }) })
  })

  it('keep nothing before the address is confirmed, and tell no one who has an account', async () => {
    const service = connectFirebase({ projectId: PROJECT, apiKey: 'x' }, null)
    const [host, port] = STORE!.split(':')
    connectFirestoreEmulator(getFirestore(getApp()), host, Number(port))
    const seen: (AccountUser | null)[] = []
    service.watch(
      (user) => seen.push(user),
      (error) => expect.unreachable(String(error)),
    )
    const email = `ada-${Date.now()}@example.org`

    // A sign-up signs no one in, and one more for the address answers the same.
    await service.signUp(email, 'analytical')
    await service.signUp(email, 'someone else')
    expect((await mails(email)).map((m) => m.requestType)).toEqual([
      'VERIFY_EMAIL',
      'PASSWORD_RESET',
    ])
    expect(seen.every((user) => user === null)).toBe(true)

    await service.signIn(email, 'analytical')
    const ada = seen.at(-1)!
    expect(ada).toMatchObject({ email, verified: false })
    const early = await service.data(ada)
    await expect(early.putArticle(article('enwiki-1'))).rejects.toMatchObject({
      code: 'permission-denied',
    })
    expect(await service.checkVerified()).toBe(false)

    await fetch((await mails(email))[0].oobLink)
    expect(await service.checkVerified()).toBe(true)
    expect(seen.at(-1)).toMatchObject({ email, verified: true })
    const data = await service.data(ada)
    await data.putArticle(article('enwiki-1'))
    expect(await data.articles()).toHaveLength(1)

    await service.deleteAccount('analytical')
    expect(seen.at(-1)).toBeNull()
    await expect(service.signIn(email, 'analytical')).rejects.toThrow()
  })
})
