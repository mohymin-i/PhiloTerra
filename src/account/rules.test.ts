/**
 * firestore.rules, and the app's own requests against them, on Firebase's
 * emulators (firebase.json). Skipped unless they are running; with the
 * Firebase CLI and Java:
 *
 *   firebase emulators:exec --project demo-philoterra "npx vitest run src/account"
 */
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore/lite'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import rules from '../../firestore.rules?raw'
import { article, note } from './fakeData'
import { deleteAllData, firestoreData } from './firestore'
import { MOST, storedFields } from './records'

// (The app's types leave Node's out.)
const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
  .process
const HOST = env.FIRESTORE_EMULATOR_HOST
const PROJECT = 'demo-philoterra'
const DENIED = { code: 'permission-denied' }

const apps: FirebaseApp[] = []
/** The database as someone signed in sees it, or (null) as its owner does, past the rules. */
function as(user: { sub: string; email_verified?: boolean } | null) {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'x' }, `test-${apps.length}`)
  apps.push(app)
  const [host, port] = HOST!.split(':')
  const db = getFirestore(app)
  connectFirestoreEmulator(db, host, Number(port), { mockUserToken: user ?? 'owner' })
  return { app, db }
}

describe.skipIf(!HOST)('firestore.rules', () => {
  let app: FirebaseApp
  let db: Firestore
  let admin: Firestore
  const usage = async () => (await getDoc(doc(admin, 'users/ada'))).data()!

  /** A change with its count, as firestore.ts makes one, with whatever a cheat alters. */
  function commit(path: string, data: object | null, count: object) {
    const batch = writeBatch(db)
    if (data) batch.set(doc(db, `users/ada/${path}`), data)
    batch.set(doc(db, 'users/ada'), {
      articles: 0,
      notes: 0,
      writes: 1,
      since: serverTimestamp(),
      at: serverTimestamp(),
      last: path,
      ...count,
    })
    return batch.commit()
  }
  const fields = storedFields(article('enwiki-1'))

  beforeAll(async () => {
    const files = [{ name: 'firestore.rules', content: rules }]
    const url = `http://${HOST}/emulator/v1/projects/${PROJECT}:securityRules`
    const res = await fetch(url, { method: 'PUT', body: JSON.stringify({ rules: { files } }) })
    expect(await res.text()).not.toContain('error')
    expect(res.ok).toBe(true)
  })
  beforeEach(async () => {
    await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
      method: 'DELETE',
    })
    ;({ app, db } = as({ sub: 'ada', email_verified: true }))
    admin = as(null).db
  })
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => deleteApp(a)))
  })

  it('take all the app does: saving, changing, listing, removing, deleting everything', async () => {
    const data = firestoreData(app, 'ada')
    await Promise.all([
      data.putArticle(article('enwiki-1')),
      data.putArticle(article('wikidata-Q762')),
      data.putNote(note('lq2x8k3a-1abc2def', 'Kyoto')),
    ])
    await data.putNote(note('lq2x8k3a-1abc2def', 'Kyoto, 1582'))
    expect((await data.articles()).map((a) => a.id)).toEqual(['enwiki-1', 'wikidata-Q762'])
    expect((await data.notes()).map((n) => n.text)).toEqual(['Kyoto, 1582'])
    expect(await usage()).toMatchObject({ articles: 2, notes: 1, writes: 4 })

    await data.deleteArticle('enwiki-1')
    await data.deleteArticle('enwiki-1') // gone already
    expect(await usage()).toMatchObject({ articles: 1, notes: 1, writes: 4 })
    await data.putArticle(article('enwiki-1'))
    expect(await usage()).toMatchObject({ articles: 2, writes: 5 })

    await deleteAllData(app, 'ada')
    expect(await data.articles()).toEqual([])
    expect(await data.notes()).toEqual([])
  })

  it('keep out strangers, and an address not confirmed', async () => {
    await firestoreData(app, 'ada').putArticle(article('enwiki-1'))
    for (const user of [
      { sub: 'eve', email_verified: true },
      { sub: 'ada', email_verified: false },
    ]) {
      const other = as(user)
      const theirs = firestoreData(other.app, 'ada')
      await expect(theirs.articles()).rejects.toMatchObject(DENIED)
      await expect(theirs.putArticle(article('enwiki-2'))).rejects.toMatchObject(DENIED)
      await expect(deleteDoc(doc(other.db, 'users/ada/articles/enwiki-1'))).rejects.toMatchObject(
        DENIED,
      )
      await expect(getDoc(doc(other.db, 'users/ada'))).rejects.toMatchObject(DENIED)
    }
  })

  it('refuse links and pictures from other sites, and ids of other forms', async () => {
    const put = (id: string, change: object) =>
      commit(`articles/${id}`, { ...fields, ...change }, { articles: 1 })
    await expect(put('enwiki-1', { url: 'https://evil.example/' })).rejects.toMatchObject(DENIED)
    await expect(
      put('enwiki-1', { url: 'https://en.wikipedia.org.evil.example/' }),
    ).rejects.toMatchObject(DENIED)
    await expect(
      put('enwiki-1', { thumbnail: 'https://evil.example/upload.wikimedia.org/' }),
    ).rejects.toMatchObject(DENIED)
    await expect(put('anything', {})).rejects.toMatchObject(DENIED)
    await put('enwiki-1', { thumbnail: 'https://upload.wikimedia.org/a.jpg' })
  })

  it('refuse a change not counted, or counted wrongly', async () => {
    const path = 'articles/enwiki-1'
    const at = doc(db, `users/ada/${path}`)
    await expect(setDoc(at, fields)).rejects.toMatchObject(DENIED)
    await expect(commit(path, fields, { articles: 0 })).rejects.toMatchObject(DENIED)
    await expect(commit(path, fields, { articles: 1, writes: 0 })).rejects.toMatchObject(DENIED)
    await expect(commit(path, null, { articles: 1 })).rejects.toMatchObject(DENIED)
    await commit(path, fields, { articles: 1 })
    // The count of the change before can't stand for another.
    await expect(setDoc(at, fields)).rejects.toMatchObject(DENIED)
    // Nor one count for two changes.
    const batch = writeBatch(db)
    const { since } = await usage()
    batch.set(at, fields)
    batch.set(doc(db, 'users/ada/articles/enwiki-2'), fields)
    batch.set(doc(db, 'users/ada'), {
      articles: 2,
      notes: 0,
      writes: 2,
      since,
      at: serverTimestamp(),
      last: 'articles/enwiki-2',
    })
    await expect(batch.commit()).rejects.toMatchObject(DENIED)
  })

  it('refuse to have the counts wound back or deleted', async () => {
    await firestoreData(app, 'ada').putArticle(article('enwiki-1'))
    const { since } = await usage()
    await expect(deleteDoc(doc(db, 'users/ada'))).rejects.toMatchObject(DENIED)
    await expect(commit('articles/enwiki-1', null, { writes: 2, since })).rejects.toMatchObject(
      DENIED,
    )
    await expect(commit('articles/none', null, { since })).rejects.toMatchObject(DENIED)
    // Starting afresh within the day.
    await expect(commit('articles/enwiki-1', fields, { articles: 1 })).rejects.toMatchObject(DENIED)
  })

  it('stop at the most kept, though what is there can still be changed or removed', async () => {
    const data = firestoreData(app, 'ada')
    await data.putNote(note('lq2x8k3a-1a', 'One'))
    await setDoc(doc(admin, 'users/ada'), { ...(await usage()), notes: MOST.notes })
    await expect(data.putNote(note('lq2x8k3a-2b', 'More'))).rejects.toMatchObject({
      code: 'philoterra/too-many-notes',
    })
    const { since } = await usage()
    const { id, ...more } = note('lq2x8k3a-2b', 'More')
    await expect(
      commit(`notes/${id}`, more, { notes: MOST.notes + 1, writes: 2, since }),
    ).rejects.toMatchObject(DENIED)
    await data.putNote(note('lq2x8k3a-1a', 'One, longer'))
    await data.deleteNote('lq2x8k3a-1a')
    await data.putNote(note('lq2x8k3a-2b', 'More'))
  })

  it('stop at the most changes in a day, and count afresh after it', async () => {
    const data = firestoreData(app, 'ada')
    await data.putArticle(article('enwiki-1'))
    const spent = { ...(await usage()), writes: MOST.writes }
    await setDoc(doc(admin, 'users/ada'), spent)
    await expect(data.putArticle(article('enwiki-2'))).rejects.toMatchObject({
      code: 'philoterra/too-many-changes',
    })
    const { since } = await usage()
    await expect(
      commit('articles/enwiki-2', fields, { articles: 2, writes: MOST.writes + 1, since }),
    ).rejects.toMatchObject(DENIED)
    await data.deleteArticle('enwiki-1') // removing always works

    const yesterday = Timestamp.fromMillis(Date.now() - 25 * 3_600_000)
    await setDoc(doc(admin, 'users/ada'), { ...(await usage()), since: yesterday })
    await data.putArticle(article('enwiki-2'))
    expect(await usage()).toMatchObject({ articles: 1, writes: 1 })
  })

  it('answer no list longer than is kept', async () => {
    const articles = collection(db, 'users/ada/articles')
    await expect(getDocs(articles)).rejects.toMatchObject(DENIED)
    await expect(getDocs(query(articles, limit(MOST.articles + 1)))).rejects.toMatchObject(DENIED)
    await getDocs(query(articles, limit(MOST.articles)))
  })
})
