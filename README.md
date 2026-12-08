# WaMark

A client-side WhatsApp QR code studio built with Next.js App Router, strict TypeScript, and Tailwind CSS. It converts a WhatsApp number and optional pre-filled message into a validated `wa.me` link and a downloadable QR code. All data stays in the browser.

## Stack

- Next.js 15 App Router with React 19
- TypeScript strict mode
- Tailwind CSS 4 with locked Vantage design tokens
- `libphonenumber-js` for country-aware phone validation
- `qr-code-styling` for dot, corner, quiet-zone, and center-badge controls
- `jspdf` for the A6 print counter card
- `lucide-react` for 1.5px stroke icons

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verify

```bash
npm run typecheck
npm run verify:libs
npm run verify:slop
npm run build
```

Library checks import TypeScript directly and require Node 22.18 or newer.

Visual QA uses Playwright at 1440x900, 1280x800, and 390x844. Install Chromium once, start the production server, then run:

```bash
npx playwright install chromium
npm run build
npm start
WAMARK_URL=http://localhost:3000 WAMARK_QA_ROUND=2 npm run qa:visual
```

Screenshots and the JSON report are written to `.qa/round2/`.

## Features

- Searchable country combobox with India (+91) default
- Live phone sanitization, E.164 validation, and formatted international display
- Four message templates with a 500-character composer counter
- Live `wa.me` URL with clipboard copy and test link
- Square, rounded, and dot QR modules and corner finders
- 10-40 px quiet-zone control
- WCAG contrast guard with a one-click Fix Contrast action
- None, WhatsApp, and custom logo center badges with automatic ECC H
- Raw QR exports at 2048x2048 and a 1600x2160 A6 counter card
- PNG, SVG, and PDF downloads plus local preset history with load, copy, and delete
