import type { User } from '@/types';

export const users: User[] = [
  {
    id: 'user-001',
    name: 'Anya Rahma',
    email: 'anya.rahma@example.com',
    measurements: {
      height: 165,
      weight: 56,
      chest: 88,
      waist: 70,
    },
    preferredFit: 'regular',
    savedLooks: ['look-001', 'look-002'],
    tryOnHistory: ['jacket-001', 'dress-001'],
  },
];

export const getDemoUser = (): User => users[0];
