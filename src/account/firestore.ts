/**
 * Saved articles and notes in Cloud Firestore, under users/{id}/articles and
 * users/{id}/notes, which firestore.rules opens to that person alone. Uses
 * Firestore Lite (plain requests, no live updates or offline queue), which
 * is a fraction of the full SDK's size; `firebase.ts` loads it lazily, so
 * only someone signed in downloads it.
 */
import type { FirebaseApp } from 'firebase/app'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  setDoc,
  writeBatch,
  type CollectionReference,
  type Firestore,
} from 'firebase/firestore/lite'
import { readArticle, readNote, storedFields } from './records'
import type { AccountData } from './service'

const COLLECTIONS = ['articles', 'notes'] as const

const userCollection = (db: Firestore, userId: string, name: (typeof COLLECTIONS)[number]) =>
  collection(db, 'users', userId, name)

async function readAll<T>(
  from: CollectionReference,
  read: (id: string, data: unknown) => T | null,
): Promise<T[]> {
  const snapshot = await getDocs(from)
  return snapshot.docs.flatMap((d) => read(d.id, d.data()) ?? [])
}

export function firestoreData(app: FirebaseApp, userId: string): AccountData {
  const db = getFirestore(app)
  const articles = userCollection(db, userId, 'articles')
  const notes = userCollection(db, userId, 'notes')
  return {
    articles: () => readAll(articles, readArticle),
    putArticle: (article) => setDoc(doc(articles, article.id), storedFields(article)),
    deleteArticle: (id) => deleteDoc(doc(articles, id)),
    notes: () => readAll(notes, readNote),
    putNote: (note) => setDoc(doc(notes, note.id), storedFields(note)),
    deleteNote: (id) => deleteDoc(doc(notes, id)),
  }
}

/** Deletes everything kept for a person, before their account goes. */
export async function deleteAllData(app: FirebaseApp, userId: string): Promise<void> {
  const db = getFirestore(app)
  for (const name of COLLECTIONS) {
    const { docs } = await getDocs(userCollection(db, userId, name))
    // Firestore takes at most 500 writes in one batch.
    for (let i = 0; i < docs.length; i += 500) {
      const batch = writeBatch(db)
      for (const d of docs.slice(i, i + 500)) batch.delete(d.ref)
      await batch.commit()
    }
  }
}
