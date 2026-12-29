import type { DocMeta } from '../types';

export type ShelfFilter = 'all' | 'book' | 'pdf' | 'newspaper' | 'note' | 'image' | 'favorite';

export const SHELF_FILTERS: Array<{ id: ShelfFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'book', label: 'Books' },
  { id: 'newspaper', label: 'Newspapers' },
  { id: 'note', label: 'Notes' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'image', label: 'Images' },
  { id: 'favorite', label: 'Favourites' },
];

export function matchesFilter(doc: DocMeta, filter: ShelfFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'favorite') return !!doc.favorite;
  return doc.kind === filter;
}

export function countsByFilter(docs: DocMeta[]): Record<ShelfFilter, number> {
  const counts: Record<ShelfFilter, number> = { all: docs.length, book: 0, pdf: 0, newspaper: 0, note: 0, image: 0, favorite: 0 };
  for (const doc of docs) {
    counts[doc.kind]++;
    if (doc.favorite) counts.favorite++;
  }
  return counts;
}
