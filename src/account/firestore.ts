/**
 * Saved articles and notes in Cloud Firestore, under users/{id}/articles and
 * users/{id}/notes, which firestore.rules opens to that person alone. Uses
 * Firestore Lite (plain requests, no live updates or offline queue), which
 * is a fraction of the full SDK's size; `firebase.ts` loads it lazily, so
 * only someone signed in downloads it.
 *
 * users/{id} itself counts what is kept and the changes made (Usage). The
 * rules take a change only together with its count, so that one account
 * can't use up the free plan's quota, which everyone shares.
 */
import type { FirebaseApp } from 'firebase/app'
import {
  collection,
  doc,
  getDocs,
  getFirestore,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type Firestore,
  type Timestamp,
  type Transaction,
} from 'firebase/firestore/lite'
import { accountErrorCode, LimitError } from './errors'
import { MOST, readArticle, readNote, storedFields } from './records'
import type { AccountData } from './service'

const KINDS = ['articles', 'notes'] as const
type Kind = (typeof KINDS)[number]

/** What a person keeps and how much they have changed, as users/{id} holds it. */
interface Usage {
  articles: number
  notes: number
  /** Changes made since `since`: when they reach MOST.writes, the count starts afresh after a day. */
  writes: number
  since: Timestamp
}

const everything = (db: Firestore, userId: string, kind: Kind) =>
  // The rules answer no longer list than this.
  query(collection(db, 'users', userId, kind), limit(MOST[kind]))

export function firestoreData(app: FirebaseApp, userId: string): AccountData {
  const db = getFirestore(app)
  const usageRef = doc(db, 'users', userId)

  /** Changes one after another: each has to count on from the last. */
  let last: Promise<unknown> = Promise.resolve()
  function inTurn(change: (t: Transaction) => Promise<void>): Promise<void> {
    const run = () => runTransaction(db, change)
    const next = last.then(run, run)
    last = next
    return next
  }

  async function readAll<T>(kind: Kind, read: (id: string, data: unknown) => T | null) {
    const { docs } = await getDocs(everything(db, userId, kind))
    return docs.flatMap((d) => read(d.id, d.data()) ?? [])
  }

  async function put(kind: Kind, id: string, fields: object): Promise<void> {
    let startingAfresh = false
    try {
      await inTurn(async (t) => {
        const ref = doc(usageRef, kind, id)
        const usage = (await t.get(usageRef)).data() as Usage | undefined
        const isNew = !(await t.get(ref)).exists()
        const kept = { articles: usage?.articles ?? 0, notes: usage?.notes ?? 0 }
        if (isNew && ++kept[kind] > MOST[kind]) throw new LimitError(kind)
        startingAfresh = usage !== undefined && usage.writes >= MOST.writes
        const counting = usage && !startingAfresh
        t.set(ref, fields)
        t.set(usageRef, {
          ...kept,
          writes: counting ? usage.writes + 1 : 1,
          since: counting ? usage.since : serverTimestamp(),
          at: serverTimestamp(),
          last: `${kind}/${id}`,
        })
      })
    } catch (error) {
      // Whether a day has passed is for the server's clock to say, not this device's.
      if (startingAfresh && accountErrorCode(error) === 'permission-denied')
        throw new LimitError('writes')
      throw error
    }
  }

  const remove = (kind: Kind, id: string) =>
    inTurn(async (t) => {
      const ref = doc(usageRef, kind, id)
      const usage = (await t.get(usageRef)).data() as Usage | undefined
      if (!(await t.get(ref)).exists()) return
      t.delete(ref)
      if (!usage) return
      t.set(usageRef, {
        articles: usage.articles,
        notes: usage.notes,
        [kind]: usage[kind] - 1,
        writes: usage.writes,
        since: usage.since,
        at: serverTimestamp(),
        last: `${kind}/${id}`,
      })
    })

  return {
    articles: () => readAll('articles', readArticle),
    putArticle: (article) => put('articles', article.id, storedFields(article)),
    deleteArticle: (id) => remove('articles', id),
    notes: () => readAll('notes', readNote),
    putNote: (note) => put('notes', note.id, storedFields(note)),
    deleteNote: (id) => remove('notes', id),
  }
}

/**
 * Deletes everything kept for a person, before their account goes. Only the
 * counts in users/{id} stay (numbers, a time and the last item's id, under
 * an id that then belongs to no one): were they deletable, deleting them
 * would be a way round the limits.
 */
export async function deleteAllData(app: FirebaseApp, userId: string): Promise<void> {
  const db = getFirestore(app)
  for (const kind of KINDS) {
    // Firestore takes at most 500 writes in one batch, and no kind has more.
    const { docs } = await getDocs(everything(db, userId, kind))
    const batch = writeBatch(db)
    for (const d of docs) batch.delete(d.ref)
    await batch.commit()
  }
}
