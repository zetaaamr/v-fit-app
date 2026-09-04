# V-FIT — Image Asset Convention

This directory holds all static image assets for the V-FIT application.

## Directory Structure

```
public/images/
├── products/
│   ├── top-001/
│   │   ├── front.jpg       ← primary product image
│   │   └── detail.jpg      ← secondary / detail image
│   ├── top-002/
│   │   ├── front.jpg
│   │   └── back.jpg
│   ├── bottom-001/
│   │   ├── front.jpg
│   │   └── side.jpg
│   ├── bottom-002/
│   │   └── front.jpg
│   ├── dress-001/
│   │   ├── front.jpg
│   │   └── detail.jpg
│   └── dress-002/
│       ├── front.jpg
│       └── back.jpg
│
├── looks/
│   ├── look-001.jpg        ← composed look preview
│   └── look-002.jpg
│
└── garments/
    └── (flat-lay garment images for virtual try-on overlay use)
```

## Naming Conventions

- All filenames: lowercase with hyphens
- Product images: `{view}.jpg` (front, back, side, detail)
- Look images: `look-{id}.jpg`
- Garment cutouts: `{product-id}-cutout.png` (transparent background for try-on)

## Notes

- Phase 0: Directories are established; photography to be populated in Phase 1.
- Use Next.js `<Image>` for all product images to get automatic optimisation.
- The mock data in `src/data/products.ts` references these exact paths.
