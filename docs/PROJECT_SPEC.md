# V-FIT — Project Specification

> **Version:** 0.1.0 (Phase 0 — Foundation)
> **Last Updated:** 2026-09-03

---

## 1. Product Purpose

V-FIT is a premium virtual fashion shopping platform that bridges the gap between online fashion browsing and the physical experience of trying on clothing.

The product addresses a fundamental problem in fashion e-commerce: customers cannot confidently assess how a garment will look on their own body before purchasing, leading to high return rates, buyer hesitation, and lower satisfaction.

---

## 2. Brand

| Property | Value |
|---|---|
| **Name** | V-FIT |
| **Tagline** | Your next look, on you. |
| **Primary CTA** | TRY IT ON |
| **Secondary CTA** | Explore Collection |
| **Positioning** | Premium fashion-tech, human and editorial |

---

## 3. Target User

**Primary user:** Fashion-conscious individuals aged 18–40 who shop for clothing online and experience uncertainty about how garments will look on them specifically.

**Pain points addressed:**
- "I don't know if this will look good on my body type."
- "I order multiple sizes and return most of them."
- "I struggle to visualise how an outfit comes together."
- "I'm not sure what size to order from this brand."

**User values:**
- Confidence in purchase decisions
- Personal style identity
- Time efficiency
- Authentic representation (not just models)

---

## 4. Core Value Proposition

> "Your next look, on you."

V-FIT allows you to:
1. **Preview clothing virtually** — see garments on your own photo
2. **Get smart size recommendations** — based on your actual measurements, not generic size charts
3. **Discover outfit combinations** — curated looks, not just individual items
4. **Shop with greater confidence** — fewer returns, better satisfaction

---

## 5. Core Features (Future State)

| Feature | Priority | Phase |
|---|---|---|
| Product catalogue (Explore) | Core | 1 |
| Product detail page | Core | 1 |
| Virtual Try-On (local/MVP) | Core | 2 |
| Smart size recommendation | Core | 2 |
| Look creation and saving | Core | 2 |
| Wishlist | Supporting | 2 |
| User profile + measurements | Supporting | 3 |
| Outfit recommendations | Enhancement | 3 |
| AI-powered try-on (external service) | Future | 4 |
| Social sharing of looks | Future | 4 |

---

## 6. Page Architecture

| Route | Page | Purpose |
|---|---|---|
| `/` | Home | Brand landing, primary CTAs |
| `/explore` | Explore | Product browsing, filtering |
| `/explore/:id` | Product Detail | Full product information, size selection, Try-On entry |
| `/try-on` | Virtual Try-On | Upload photo, select garment, see result |
| `/try-on/result` | Try-On Result | Show result, size recommendation, add to cart/wishlist |
| `/looks` | Looks | Curated and user-generated outfit combinations |
| `/wishlist` | Wishlist | Saved products |
| `/profile` | Profile | User measurements, preferences, try-on history |

---

## 7. Navigation Architecture

### Desktop
```
V-FIT          Explore · Try On · Looks          ♡  👤
```

### Mobile (Bottom Tab Bar)
```
Home · Explore · Try On · Looks · Profile
```

The **Try On** action is intentionally positioned as the primary experience, accessible from both navigation systems.

---

## 8. MVP Scope (Phase 0 — Foundation)

Phase 0 delivers:
- ✅ Clean Next.js 16 App Router project (TypeScript)
- ✅ Design token system (CSS custom properties)
- ✅ Global CSS reset and base styles
- ✅ Typography system (Manrope + Inter)
- ✅ All TypeScript domain types (User, Product, SizeChart, Look, TryOnInput, TryOnResult)
- ✅ Typed mock data (6 products, 1 user, 2 looks)
- ✅ TryOnProcessor abstraction (interface + mock implementation)
- ✅ Reusable UI component library (15 components)
- ✅ Desktop Nav + Mobile bottom tab nav
- ✅ All 6 routes with placeholder page shells
- ✅ Image asset directory structure
- ✅ Documentation (this file + DESIGN_SYSTEM.md)

Phase 0 does **not** include:
- ❌ Complete page implementations
- ❌ Real virtual try-on
- ❌ Backend or database
- ❌ Authentication
- ❌ AI integration

---

## 9. Technical Architecture

```
src/
├── app/                   Next.js App Router pages
├── components/
│   ├── ui/                Design system primitives
│   ├── product/           Product-domain components
│   └── layout/            Navigation and layout shells
├── data/                  Typed mock data
├── types/                 TypeScript domain interfaces
├── lib/
│   ├── utils.ts           Generic utilities
│   └── tryon/             TryOn abstraction (isolated)
└── styles/
    ├── tokens.css         All CSS custom properties
    └── globals.css        Reset, base styles (imports tokens)
```

### Architectural Rules

1. **App Router only** — no Pages Router patterns
2. **TypeScript only** — no `any` without justification
3. **CSS Modules** for component-specific styles
4. **Global CSS** only for reset and design tokens
5. **No Tailwind** — design tokens via CSS custom properties
6. **No business logic** inside page components
7. **TryOnProcessor is isolated** — UI never calls AI services directly
8. **Mock data is typed** — shapes remain compatible when replaced with real API

---

## 10. TryOn Architecture

```
TryOnInput (userId, productId, userPhoto)
    ↓
TryOnProcessor.process()           ← interface — stable contract
    ↓
TryOnResult (resultImage, confidence, sizeRecommendation, timestamp)
```

**Phase 0:** `MockTryOnProcessor` — returns echo result + local size recommendation  
**Phase 2:** Replace `MockTryOnProcessor` with real computer vision implementation  
**Phase 4:** Replace with `AITryOnProcessor` calling an external service  

Page-level code calls `processTryOn(input)` — never changes regardless of implementation.

---

## 11. Future Development Scope

| Phase | Focus |
|---|---|
| **Phase 1** | Home page design, Explore catalogue, Product Detail page |
| **Phase 2** | Virtual Try-On experience (MVP, local), Size recommendation engine, Looks feature |
| **Phase 3** | User Profile, Wishlist persistence, Measurements management |
| **Phase 4** | AI try-on integration, Outfit recommendations, Social sharing |
| **Phase 5** | Performance optimization, SEO, Analytics, Production readiness |

---

## 12. Key UX Principles

1. **Fashion-first** — The product must feel like a premium fashion brand, not a tech product
2. **Confident shopping** — Every feature should reduce purchase hesitation
3. **Personal relevance** — Show users how things look *on them*, not on models
4. **Minimal friction** — The try-on flow must be as effortless as possible
5. **Generous whitespace** — Never cluttered; let the clothing breathe
6. **Strong hierarchy** — Typography and layout communicate priority instantly
