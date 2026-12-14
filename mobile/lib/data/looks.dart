import '../models/models.dart';

/// Look kurasi (diport dari `src/data/looks.ts`).
final List<Look> curatedLooks = [
  Look(
    id: 'look-001',
    title: 'Edgy Street',
    productIds: const ['jacket-001', 'trouser-001'],
    createdAt: DateTime.utc(2026, 8, 15, 10, 30),
  ),
  Look(
    id: 'look-002',
    title: 'Festive Gold',
    productIds: const ['dragon-001', 'accessory-001'],
    createdAt: DateTime.utc(2026, 8, 22, 14, 0),
  ),
];
