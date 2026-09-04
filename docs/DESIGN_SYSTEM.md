# V-FIT — Design System

> **Version:** 0.1.0 (Phase 0 — Foundation)
> **Last Updated:** 2026-09-03

---

## 1. Visual Direction

V-FIT's visual identity is **fashion-first, technology-second**.

The design should feel like a premium fashion editorial brand — sophisticated, clean, and human — not a generic SaaS or AI product dashboard.

**Guiding references:**
- Premium fashion e-commerce (Toteme, A.P.C., COS)
- Editorial typography-led layouts
- Generous whitespace and restraint
- Neutral, curated color palettes

**Avoid:**
- Neon / AI aesthetics
- Excessive gradients
- Glassmorphism (subtle use only if functionally justified)
- Generic SaaS dashboard patterns
- Cluttered layouts
- Excessive decorative elements
- Cards everywhere

---

## 2. Color System

All colors are defined as CSS custom properties in `src/styles/tokens.css`.

| Token | Value | Usage |
|---|---|---|
| `--color-bg` | `#F7F5F0` | Page background — warm off-white |
| `--color-text-primary` | `#171717` | Primary text, headings, key UI |
| `--color-text-secondary` | `#6F6B64` | Supporting text, labels, metadata |
| `--color-surface` | `#FFFFFF` | Card backgrounds, form inputs, modals |
| `--color-surface-muted` | `#F0EDE7` | Subtle tinted surface for hover states |
| `--color-border` | `#E5E1D9` | Borders, dividers, subtle separators |
| `--color-border-strong`| `#C8C3BA` | Stronger border for focused/interactive elements |
| `--color-accent` | `#7B6958` | Primary brand accent — warm terracotta-brown |
| `--color-accent-hover` | `#6A5A4A` | Accent hover state (darker) |
| `--color-accent-subtle`| `#F0EAE3` | Very light accent tint for badges/chips |
| `--color-success` | `#68745D` | Positive/success states — muted sage green |
| `--color-error` | `#A0392B` | Error states |
| `--color-error-bg` | `#FDF2F0` | Error state backgrounds |
| `--color-disabled` | `#B8B4AD` | Disabled text and elements |
| `--color-overlay` | `rgba(23, 23, 23, 0.52)` | Modal/dialog overlays |
| `--color-focus-ring` | `#7B6958` | Keyboard focus indicator |

### Color Principles

- Do not introduce new prominent colors without a functional reason
- Use `--color-accent` sparingly — it should highlight, not overwhelm
- Background is warm (`#F7F5F0`), not pure white — maintain this throughout
- All text must meet WCAG AA contrast against their background

---

## 3. Typography

### Font Families

| Token | Font | Usage |
|---|---|---|
| `--font-display` | **Manrope** | Headings, display text, brand name, editorial titles |
| `--font-body` | **Inter** | Body text, navigation, labels, form controls, buttons |

### Type Scale

| Token | Size | Use Case |
|---|---|---|
| `--text-xs` | 12px | Metadata, badges, eyebrows, captions |
| `--text-sm` | 14px | Body text (compact), labels, secondary info |
| `--text-base` | 16px | Default body text |
| `--text-lg` | 18px | Emphasis body, sublines |
| `--text-xl` | 20px | Small headings, card titles |
| `--text-2xl` | 24px | Section headings |
| `--text-3xl` | 30px | Page headings |
| `--text-4xl` | 36px | Major section headings |
| `--text-5xl` | 48px | Hero subheadings |
| `--text-6xl` | 60px | Hero headings |
| `--text-7xl` | 72px | Display / large editorial |

### Weight Tokens

| Token | Value |
|---|---|
| `--weight-regular` | 400 |
| `--weight-medium` | 500 |
| `--weight-semibold` | 600 |
| `--weight-bold` | 700 |
| `--weight-extrabold`| 800 |

### Letter Spacing

- Headings (display): `--tracking-tight` (`-0.02em`)
- Navigation/labels (uppercase): `--tracking-widest` (`0.12em`)
- Body text: `--tracking-normal` (`0`)

### Typographic Principles

1. Display font (Manrope) only for headings and editorial titles
2. Body font (Inter) for all UI text
3. ALL CAPS with wide tracking for labels, nav items, badges, eyebrows
4. Avoid underlines except for inline prose links
5. Line-height `1.2` for headings; `1.65` for body copy

---

## 4. Spacing

All spacing uses an 8px base grid. Tokens:

| Token | Value | Usage |
|---|---|---|
| `--space-1` | 4px | Micro gaps (icon + label) |
| `--space-2` | 8px | Inline spacing, small gaps |
| `--space-3` | 12px | Form element padding |
| `--space-4` | 16px | Base padding unit |
| `--space-5` | 20px | Medium gaps |
| `--space-6` | 24px | Card padding, section sub-gaps |
| `--space-8` | 32px | Component separation |
| `--space-10` | 40px | Medium section spacing |
| `--space-12` | 48px | Large section spacing |
| `--space-16` | 64px | Section-level vertical rhythm |
| `--space-20` | 80px | Hero / large section padding |
| `--space-24` | 96px | Maximum section padding |

---

## 5. Breakpoints

V-FIT uses a **mobile-first** responsive strategy.

| Name | Min-width | Context |
|---|---|---|
| (default) | 0 | Mobile |
| sm | 640px | Large mobile / small tablet |
| md | 768px | Tablet — desktop nav appears |
| lg | 1024px | Desktop |
| xl | 1280px | Large desktop |
| 2xl | 1536px | Wide desktop |

### Responsive Principles

- Mobile is a first-class experience, not an afterthought
- Desktop nav is hidden below `768px`; mobile bottom tab bar hides at `768px`+
- Typography scales up gracefully on larger viewports using `clamp()`
- Container padding increases at each breakpoint (16px → 24px → 32px → 40px)
- Touch targets are never smaller than 44×44px

---

## 6. Border & Radius

| Token | Value | Usage |
|---|---|---|
| `--radius-xs` | 2px | Small details |
| `--radius-sm` | 4px | Buttons, focus rings |
| `--radius-md` | 8px | Form inputs, small cards |
| `--radius-lg` | 12px | Product cards, main cards |
| `--radius-xl` | 16px | Modals, large panels |
| `--radius-2xl`| 24px | Mobile modal sheet tops |
| `--radius-full` | 9999px | Badges, pills, circular elements |
| `--border-width` | 1px | All borders (1px, no thicker) |

---

## 7. Shadow

| Token | Value | Usage |
|---|---|---|
| `--shadow-xs` | 0 1px 2px (opacity 0.04) | Micro-elevation |
| `--shadow-sm` | 0 1px 4px (opacity 0.06) | Resting state of minor elements |
| `--shadow-md` | 0 4px 16px (opacity 0.08) | Card hover states |
| `--shadow-lg` | 0 8px 28px (opacity 0.10) | Floating panels |
| `--shadow-xl` | 0 20px 48px (opacity 0.12) | Modals, dialogs |

Shadows use `rgba(23, 23, 23, ...)` — never coloured shadows.

---

## 8. Motion

| Token | Value | Usage |
|---|---|---|
| `--duration-fast` | 120ms | Micro-interactions (button press scale) |
| `--duration-base` | 200ms | Default transitions (hover, border, color) |
| `--duration-slow` | 320ms | Larger state changes (modal entrance) |
| `--ease-standard` | `cubic-bezier(0.4, 0, 0.2, 1)` | General purpose |
| `--ease-decelerate` | `cubic-bezier(0, 0, 0.2, 1)` | Enter animations (slide in) |
| `--ease-accelerate` | `cubic-bezier(0.4, 0, 1, 1)` | Exit animations (slide out) |

### Motion Principles

- All interactive elements must have transition states
- No abrupt jumps — use eased transitions
- Motion should reinforce information hierarchy (e.g. cards elevate on hover)
- Strictly respect `prefers-reduced-motion` using the CSS media query hook to disable durations where appropriate.

---

## 9. Component Principles

### What Makes a Good V-FIT Component

1. **Purposeful** — only exists because V-FIT will actually use it
2. **Typed** — all props typed with TypeScript, no implicit `any`
3. **Accessible** — semantic HTML, visible focus states, aria labels
4. **Token-based** — uses CSS custom properties, never hardcoded values
5. **Module-scoped** — component-specific CSS lives in a `.module.css` file
6. **Not over-abstracted** — solve real problems, don't speculate

### Component Hierarchy

```
UI Primitives (Button, Text, Heading, Input…)
    ↓
Domain Components (ProductCard, LookCard…)
    ↓
Layout Shells (Nav, MobileNav, Container, Section)
    ↓
Page Components (app/page.tsx, app/explore/page.tsx…)
```

Page components compose — they do not contain business logic.

---

## 10. Interaction Principles

1. **Every interactive element has a hover state** — no dead surfaces
2. **Buttons press down** — subtle `scale(0.98)` on `:active`
3. **Links underline via pseudo-element** — not native text-decoration
4. **Focus rings are always visible** — `2px solid --color-focus-ring, offset 3px`
5. **Loading states are always shown** — never leave the user without feedback
6. **Empty states are designed** — not blank white screens
7. **Icons are supplemental** — never the sole communication method

---

## 11. Accessibility Principles

1. Use semantic HTML (`<nav>`, `<main>`, `<article>`, `<button>`, `<a>`)
2. All `<button>` elements are real buttons (not `<div>` with `onClick`)
3. All icon-only buttons have `aria-label`
4. All form inputs have associated `<label>` elements
5. Images have meaningful `alt` text (or `alt=""` if purely decorative)
6. Focus order follows visual reading order
7. Colour contrast: minimum 4.5:1 for normal text, 3:1 for large text
8. Touch targets: minimum 44×44px
9. `role="alert"` for error messages that appear dynamically
10. `aria-live` for loading states

---

## 12. Image Strategy

- All images use Next.js `<Image>` for automatic format conversion and lazy loading
- Product images are stored at `/public/images/products/{product-id}/{view}.jpg`
- Look preview images at `/public/images/looks/{look-id}.jpg`
- Garment cutouts for try-on at `/public/images/garments/{product-id}-cutout.png`
- No scattered remote URLs — all references go through `src/data/products.ts`
- Alt text follows pattern: `{Product Name} — {view}, {colorway}`
