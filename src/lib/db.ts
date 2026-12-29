import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Bookmark, DayStat, DocMeta, Highlight, Settings, VocabEntry } from '../types';

interface KagazDB extends DBSchema {
  docs: { key: string; value: DocMeta };
  assets: { key: string; value: { id: string; blob: Blob } };
  highlights: {
    key: string;
    value: Highlight;
    indexes: { byDoc: string };
  };
  vocab: { key: string; value: VocabEntry };
  bookmarks: {
    key: string;
    value: Bookmark;
    indexes: { byDoc: string };
  };
  stats: { key: string; value: DayStat };
  settings: { key: string; value: unknown };
}

let dbPromise: Promise<IDBPDatabase<KagazDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<KagazDB>> {
  if (!dbPromise) {
    dbPromise = openDB<KagazDB>('kagaz-reading-room', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('assets')) db.createObjectStore('assets', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('highlights')) {
          const s = db.createObjectStore('highlights', { keyPath: 'id' });
          s.createIndex('byDoc', 'docId');
        }
        if (!db.objectStoreNames.contains('vocab')) db.createObjectStore('vocab', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('bookmarks')) {
          const s = db.createObjectStore('bookmarks', { keyPath: 'id' });
          s.createIndex('byDoc', 'docId');
        }
        if (!db.objectStoreNames.contains('stats')) db.createObjectStore('stats', { keyPath: 'date' });
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      },
    });
  }
  return dbPromise;
}

export async function putAsset(id: string, blob: Blob): Promise<void> {
  const db = await getDB();
  await db.put('assets', { id, blob });
}

export async function getAssetBlob(id: string): Promise<Blob | undefined> {
  const db = await getDB();
  return (await db.get('assets', id))?.blob;
}

export async function deleteAsset(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('assets', id);
}

export async function loadSettings(): Promise<Partial<Settings> | undefined> {
  const db = await getDB();
  return (await db.get('settings', 'app')) as Partial<Settings> | undefined;
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await getDB();
  await db.put('settings', settings, 'app');
}

export async function loadHighlightsForDoc(docId: string): Promise<Highlight[]> {
  const db = await getDB();
  return db.getAllFromIndex('highlights', 'byDoc', docId);
}

export async function loadBookmarksForDoc(docId: string): Promise<Bookmark[]> {
  const db = await getDB();
  return db.getAllFromIndex('bookmarks', 'byDoc', docId);
}
