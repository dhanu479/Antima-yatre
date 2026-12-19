# Antima Yatre Brand Emblem Update

Replace the current SVG placeholder emblem across every page, the Staff Portal header, and the browser favicon with the uploaded **Antima Yatre (ಅಂತಿಮ ಯಾತ್ರೆ)** ceremonial crest artwork while preserving the site's compact header, hero, and footer proportions.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> Please review the confirmed choices and default framing below before execution begins.

- **Confirmed Scope**: Update the logo across all six public pages (Navbar, Home Hero, and Footer), the Staff Portal header, and the browser tab favicon.
- **Confirmed Sizing**: Keep the existing compact display dimensions across every placement (`40px–44px` in navigation bars, `80px–96px` in the Home Hero, and `56px` in the Footer) so the top navigation height and layout geometry stay unchanged.
- **Recommended Default — Emblem Framing**: Because the uploaded artwork sits on a white square canvas, render it inside a **circular gold-rimmed frame** with subtle inner zoom (`object-cover` with slight scale compensation) so the outer white corners disappear cleanly against the Deep Royal Midnight (`#0C1B33`) surfaces.

---

## 1. Overview & Core Concept

- **What It Does**: Unifies brand identity across the entire Antima Yatre web application by replacing the inline vector icon with the authentic uploaded Antima Yatre crest everywhere the emblem appears—including browser tabs and bookmarks.
- **Target Audience**: Bereaved families in Bengaluru visiting the public website in English or Kannada, as well as Bengaluru coordination staff operating inside the Staff Portal.
- **Key Value**: Establishes instant visual trust, cultural authenticity, and brand consistency between the printed/social Antima Yatre emblem and the live digital platform.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  - **Public Website Visitors**: See the updated Antima Yatre crest immediately in the sticky top bar on Home, About Us, Our Services, Rituals & Guidance, Facilities & Gallery, and Contact Us, as well as prominently beside the bilingual headline on the Home Hero and in the Footer. Clicking the top-bar emblem + wordmark continues to navigate smoothly back to the Home page.
  - **Staff Coordinators**: See the matching crest in the Staff Portal header when managing family enquiries, service descriptions, gallery photos, and contact settings.
  - **Browser Tab & Bookmarks**: Display the updated Antima Yatre crest as the site favicon.
- **Visual Identity & Theme**:
  - *Color Palette & Surface Harmony*: Deep Royal Midnight (`--color-primary: #0C1B33`) canvas paired with Diya Warm Gold (`--color-secondary: #D4A853`) framing borders and Serene Alabaster (`--color-surface: #F7F9FC`) page body.
  - *Typography & Layout Contract*: Preserve the strict single-row, three-zone Top Bar contract (`[Emblem + ANTIMA YATRE wordmark]` — `[Single-line nav links]` — `[EN/ಕನ್ನಡ toggle + Call CTA]`) with Playfair display headings and Plus Jakarta Sans + Noto Sans Kannada body text.
  - *Circular Crop & Resilience*: Wrap the crest in an `overflow-hidden rounded-full` container with `object-cover` and slight scale adjustment so the circular outer border of the emblem aligns neatly with the gold ring without white corners bleeding into the dark navy header. Include a graceful inline fallback if the image ever fails to load so no broken image frame can appear.
- **Interactive Feedback & Motion**: Zero layout shift during page loads or route switches; crisp focus ring (`focus-visible:ring-2 focus-visible:ring-secondary`) retained on interactive brand links.

---

## 3. Key Product Decisions & Trade-Offs

- **Single Shared Emblem Component**
  - *Chosen Approach*: Update the centralized emblem component so every consumer (Navbar, Home Hero, Footer, and Staff Portal header) automatically renders the new crest with consistent circular clipping, gold border alignment, alt text, and fallback protection.
  - *Why*: Eliminates visual drift across pages and guarantees any future brand asset update propagates everywhere in one place.
  - *Alternatives Considered*: Replacing `<img>` tags individually on each page—rejected because it introduces duplicate crop/fallback logic and risks inconsistency between public pages and Staff Portal.

- **Circular Gold-Rimmed Crop vs. Square Badge**
  - *Chosen Approach*: Crop tightly to the circular crest inside a rounded-full gold-bordered container (`bg-primary`) with subtle zoom so the white background outside the crest's circular perimeter is masked cleanly.
  - *Why*: The uploaded logo is already a circular medallion with a dark navy interior that harmonizes naturally with `#0C1B33`; leaving white square edges on dark headers would break the refined editorial palette.
  - *Alternatives Considered*: Keeping a white medallion halo—available as an easy styling tweak if you prefer the outer white border visible.

- **Direct Local Asset Reference**
  - *Chosen Approach*: Reference the uploaded local static asset directly for both the emblem component and the HTML `<link rel="icon">` / `apple-touch-icon` tags.
  - *Why*: Guarantees reliable zero-latency loading across development and production builds without external CDN dependencies.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Static Brand Asset (Uploaded PNG)                    │
│        /assets/aistudio/Gemini_Generated_Image_wcif9uwcif9uwcif...      │
└───────────────────┬────────────────────────────────────┬────────────────┘
                    │                                    │
                    ▼                                    ▼
┌──────────────────────────────────────┐  ┌───────────────────────────────┐
│        HTML Document Head            │  │    Shared Emblem Component    │
│  • <link rel="icon" ...>             │  │  • Circular overflow mask     │
│  • <link rel="apple-touch-icon" ...> │  │  • Subtle scale-to-crest crop │
└──────────────────────────────────────┘  │  • Resilient error fallback   │
                                          └───────────────┬───────────────┘
                                                          │
          ┌───────────────────────┬───────────────────────┼───────────────────────┐
          ▼                       ▼                       ▼                       ▼
┌───────────────────┐   ┌───────────────────┐   ┌───────────────────┐   ┌───────────────────┐
│   Global Navbar   │   │     Home Hero     │   │   Global Footer   │   │ Staff Portal Bar  │
│  (40–44px compact)│   │  (80–96px compact)│   │   (56px compact)  │   │  (40–44px compact)│
│  All 6 public views│  │  Bilingual lockup │   │  All 6 public views│  │  Operations view  │
└───────────────────┘   └───────────────────┘   └───────────────────┘   └───────────────────┘
```

- **Data Model & State**: No changes required to `localStorage` schemas, bilingual translation state, enquiries, services, or gallery data.
- **Interactive Component & State Mapping**:
  - The shared emblem component tracks an image-load error flag (`hasError`) so if the image cannot load, it seamlessly falls back to the clean vector flame motif rather than rendering a broken image box.
  - Clicking the Navbar brand button continues to invoke `navigate('home')` and close the mobile drawer when open.
  - All existing bilingual (`EN | ಕನ್ನಡ`) toggles, navigation routes, booking forms, and Staff Admin controls remain completely intact and unaffected.
