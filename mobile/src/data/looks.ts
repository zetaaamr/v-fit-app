import type { Look } from '@/types';

export const looks: Look[] = [
  {
    id: 'look-001',
    userId: 'user-001',
    products: ['jacket-001', 'trouser-001'],
    previewImage: '/images/looks/look-001.jpg',
    createdAt: '2026-08-15T10:30:00Z',
  },
  {
    id: 'look-002',
    userId: 'user-001',
    products: ['dragon-001', 'accessory-001'],
    previewImage: '/images/looks/look-002.jpg',
    createdAt: '2026-08-22T14:00:00Z',
  },
];

export const getLookById = (id: string): Look | undefined =>
  looks.find((l) => l.id === id);

export const getLooksByUser = (userId: string): Look[] =>
  looks.filter((l) => l.userId === userId);
