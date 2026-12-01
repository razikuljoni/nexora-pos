# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev          # Dev server on :3000
pnpm lint         # ESLint 9 flat config (eslint.config.mjs)
npx tsc --noEmit  # Standalone TypeScript typecheck
pnpm build        # Production Next.js build (fails on TS errors)
pnpm pages:build  # Cloudflare Pages build (@cloudflare/next-on-pages)
```

CI workflow (`.github/workflows/ci.yml`): `lint` → `tsc --noEmit` → `build` → deploy (Node 24).
Note: No test framework is configured in this repository.

## Architecture & Structure

- **Offline-First PWA**: Zero server database. All business data persists locally in IndexedDB (`nexora_pos_db`) via Dexie.
- **App Routing**: `app/page.tsx` (`NexoraPOSApp`) acts as the main view orchestrator managing tabs (checkout, inventory, shifts, orders, dashboard, settings). `app/verify` is the public receipt verification page.
- **Database Schema**: `lib/db.ts` is the authoritative Dexie schema (20+ tables). Bump `version(n)` for schema changes.
- **Domain Services**: `lib/services/` holds ACID transaction logic (sales, cash drawer, inventory, receipts, sync). All data mutations must use Dexie `.transaction()` blocks.
- **Types & Mock Data**: `lib/types.ts` is the single source for domain types. `lib/mockData.ts` seeds initial catalog/users on first load.
- **API Routes**: `app/api/products/generate-image/route.ts` (Gemini API, edge runtime).

## Tech Stack & Constraints

- **Stack**: Next.js 16 (App Router), React 19, Strict TypeScript, Tailwind CSS v4 (CSS-first configuration).
- **Icons & UI**: `lucide-react` only. No inline styles.
- **Package Manager**: `pnpm` (`pnpm-lock.yaml` only).
- **Version Pins**: TypeScript pinned to `^6.0.3` and ESLint pinned to `9.39.1` for Next 16 plugin compatibility. Do not upgrade to TS 7 or ESLint 10.
- **Config Notes**: ESLint uses `eslint.config.mjs` (flat config). `next.config.ts` includes a `DISABLE_HMR` Webpack block — do not modify.
