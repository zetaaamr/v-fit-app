# V-FIT — Phase 0: Implementation Plan

## 1. Workspace Assessment

**Status:** Empty directory — greenfield project.

---

## 2. Technology Stack Decision

| Concern | Choice | Rationale |
|---|---|---|
| Framework | **Next.js 16 (App Router)** | File-based routing, server components, scalable architecture, ideal for e-commerce |
| Language | **TypeScript** | Type-safe data models for User, Product, Look; critical for a scalable product |
| Styling | **Vanilla CSS (CSS Modules + global tokens)** | Maximum control, no framework lock-in, aligns with brand direction |
| Fonts | **Google Fonts — Manrope + Inter** | As specified in brief |
| Package Manager | **npm** |  Standard, no special requirements |
| Icons | **Lucide React** | Lightweight, tree-shakeable, fashion-compatible icon set |
| Mock Data | **TypeScript `.ts` files** in `/src/data` | Typed and structured; easy to replace with API calls later |

> **No external AI, no backend, no database in Phase 0.**

---

## 3. Directory Structure

```
d:\College\ICT Lab\V-FIT\
├── public/
│   └── images/
│       ├── products/       ← product imagery (organized by product ID)
│       └── looks/          ← look preview images
├── src/
│   ├── app/                ← Next.js App Router pages
│   │   ├── layout.tsx      ← root layout (Nav + fonts)
│   │   ├── page.tsx        ← Home (placeholder)
│   │   ├── explore/
│   │   │   └── page.tsx    ← Explore (placeholder)
│   │   ├── try-on/
│   │   │   └── page.tsx    ← Virtual Try-On (placeholder)
│   │   ├── looks/
│   │   │   └── page.tsx    ← Looks (placeholder)
│   │   ├── wishlist/
│   │   │   └── page.tsx    ← Wishlist (placeholder)
│   │   └── profile/
│   │       └── page.tsx    ← Profile (placeholder)
│   │
│   ├── components/
│   │   ├── ui/             ← Primitive design system components
│   │   │   ├── Button.tsx
│   │   │   ├── IconButton.tsx
│   │   │   ├── Text.tsx
│   │   │   ├── Heading.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── Select.tsx
│   │   │   ├── Checkbox.tsx
│   │   │   ├── Badge.tsx
│   │   │   ├── Card.tsx
│   │   │   ├── Container.tsx
│   │   │   ├── Section.tsx
│   │   │   ├── Modal.tsx
│   │   │   ├── LoadingState.tsx
│   │   │   ├── EmptyState.tsx
│   │   │   └── ErrorState.tsx
│   │   │
│   │   ├── product/        ← Product-specific components
│   │   │   └── ProductCard.tsx
│   │   │
│   │   └── layout/         ← Navigation and layout shells
│   │       ├── Nav.tsx
│   │       └── MobileNav.tsx
│   │
│   ├── data/               ← Structured mock data
│   │   ├── products.ts
│   │   ├── looks.ts
│   │   └── users.ts
│   │
│   ├── types/              ← TypeScript type definitions
│   │   └── index.ts        ← User, Product, SizeChart, Look, TryOnInput/Result
│   │
│   ├── lib/                ← Utility functions and future logic stubs
│   │   ├── utils.ts        ← formatPrice, cn, etc.
│   │   └── tryon/
│   │       └── index.ts    ← TryOnProcessor stub (separated concern)
│   │
│   └── styles/
│       ├── globals.css     ← CSS custom properties (design tokens) + resets
│       └── tokens.css      ← Color, typography, spacing tokens (imported by globals)
│
├── docs/
│   ├── PROJECT_SPEC.md
│   └── DESIGN_SYSTEM.md
│
├── next.config.ts
├── tsconfig.json
└── package.json
```

---

## 4. Design Tokens (CSS Custom Properties)

All tokens live in `src/styles/globals.css` as `:root` variables.

### Colors
```css
--color-bg:           #F7F5F0;
--color-text-primary: #171717;
--color-text-secondary: #6F6B64;
--color-surface:      #FFFFFF;
--color-border:       #E5E1D9;
--color-accent:       #7B6958;
--color-success:      #68745D;
```

### Typography
```css
--font-display: 'Manrope', sans-serif;
--font-body:    'Inter', sans-serif;

/* Scale */
--text-xs:   0.75rem;
--text-sm:   0.875rem;
--text-base: 1rem;
--text-lg:   1.125rem;
--text-xl:   1.25rem;
--text-2xl:  1.5rem;
--text-3xl:  1.875rem;
--text-4xl:  2.25rem;
--text-5xl:  3rem;
--text-6xl:  3.75rem;
```

### Spacing
```css
--space-1:  0.25rem;  /* 4px */
--space-2:  0.5rem;   /* 8px */
--space-3:  0.75rem;  /* 12px */
--space-4:  1rem;     /* 16px */
--space-5:  1.25rem;  /* 20px */
--space-6:  1.5rem;   /* 24px */
--space-8:  2rem;     /* 32px */
--space-10: 2.5rem;   /* 40px */
--space-12: 3rem;     /* 48px */
--space-16: 4rem;     /* 64px */
--space-20: 5rem;     /* 80px */
--space-24: 6rem;     /* 96px */
```

### Breakpoints
```css
/* Mobile-first */
--bp-sm:  640px;
--bp-md:  768px;
--bp-lg:  1024px;
--bp-xl:  1280px;
--bp-2xl: 1536px;
```

---

## 5. Type Definitions

All defined in `src/types/index.ts`:

- `User` — id, name, measurements, preferences, savedLooks, tryOnHistory
- `Product` — id, name, category, price, colors, images, description, sizes, sizeChart
- `SizeChart` — per-size measurements (chest, waist, length, sleeve)
- `Look` — id, userId, products, previewImage, createdAt
- `TryOnInput` — userId, productId, userPhoto
- `TryOnResult` — resultImage, confidence, sizeRecommendation, timestamp

---

## 6. Mock Data

- **`products.ts`** — 6 products (2 tops, 2 bottoms, 2 dresses) with typed SizeChart entries
- **`users.ts`** — 1 mock user with measurements
- **`looks.ts`** — 2 looks composed from the product mock data

---

## 7. Component Specifications

### UI Primitives
| Component | Props | Notes |
|---|---|---|
| `Button` | variant (primary/secondary/ghost/outline), size (sm/md/lg), disabled, loading | Primary = accent fill |
| `IconButton` | icon, label (aria), size, variant | Accessible icon-only button |
| `Text` | as (p/span), size, color, weight | Wraps semantic element |
| `Heading` | as (h1-h6), size, weight | Uses Manrope |
| `Input` | label, error, hint, ...HTMLInputProps | Accessible with visible label |
| `Select` | label, options, error | Native select for accessibility |
| `Checkbox` | label, checked, onChange | Custom styled, keyboard accessible |
| `Badge` | variant (default/success/accent), label | Small status indicator |
| `Card` | children, padding, border | Generic surface container |
| `ProductCard` | product, onWishlist | Image + name + price + CTA |
| `Container` | children, size (sm/md/lg/full) | Centered layout wrapper |
| `Section` | children, spacing | Page section with consistent vertical rhythm |
| `Modal` | isOpen, onClose, title, children | Focus-trapped, keyboard dismissible |
| `LoadingState` | message | Spinner + label |
| `EmptyState` | title, description, action | Zero-state screen |
| `ErrorState` | title, description, retry | Error boundary presentation |

### Layout
- `Nav` — desktop horizontal nav with logo, links, and icon actions
- `MobileNav` — bottom tab bar with 5 items

---

## 8. Route Structure (Placeholders)

All placeholder pages will show a consistent "Coming Soon" treatment using `EmptyState` or a minimal page shell — not a blank white screen.

| Route | Component | Phase 0 State |
|---|---|---|
| `/` | `app/page.tsx` | Minimal hero placeholder |
| `/explore` | `app/explore/page.tsx` | Placeholder with EmptyState |
| `/try-on` | `app/try-on/page.tsx` | Placeholder with TryOn shell |
| `/looks` | `app/looks/page.tsx` | Placeholder with EmptyState |
| `/wishlist` | `app/wishlist/page.tsx` | Placeholder with EmptyState |
| `/profile` | `app/profile/page.tsx` | Placeholder with EmptyState |

---

## 9. TryOn Architecture Stub

Located at `src/lib/tryon/index.ts`:
```
TryOnInput → TryOnProcessor.process() → TryOnResult
```
The processor in Phase 0 returns a mock result. The interface is defined so a real AI service can slot in later with zero changes to calling code.

---

## 10. Documentation Deliverables

- `docs/PROJECT_SPEC.md` — full product specification
- `docs/DESIGN_SYSTEM.md` — design tokens, typography, component principles

---

## 11. Implementation Order

1. Scaffold Next.js 16 project with TypeScript
2. Install dependencies (lucide-react)
3. Configure `next.config.ts`, `tsconfig.json`
4. Create `src/styles/globals.css` with all design tokens
5. Create `src/types/index.ts`
6. Create `src/data/` mock data files
7. Create `src/lib/utils.ts` and `src/lib/tryon/index.ts`
8. Build UI primitive components (`src/components/ui/`)
9. Build layout components (`src/components/layout/`)
10. Build `ProductCard` component
11. Create `src/app/layout.tsx` (root layout with Nav)
12. Create all route placeholder pages
13. Write `docs/PROJECT_SPEC.md`
14. Write `docs/DESIGN_SYSTEM.md`
15. Run dev server and verify

---

## 12. Key Architectural Decisions to Preserve

- **App Router only** — do not mix Pages Router patterns
- **CSS Modules for components, global tokens for design system** — not utility classes
- **All design tokens as CSS custom properties** — not JS objects, not hardcoded values
- **TryOnProcessor is isolated** — future AI service replaces only that module
- **Mock data is typed** — shapes must remain compatible when replaced with real API
- **No business logic in page components** — pages compose, logic lives in `lib/`
