# `client/` — React, TypeScript, Vite & Tailwind Frontend

This folder contains the Decision Desk web interface. It contains **zero decision logic**: it calls the Express API, renders results, and keeps all UI state strictly in React state (**no `localStorage` or `sessionStorage`**).

## Structure
- `index.html` — App entry HTML and Inter font link.
- `vite.config.ts` — Builds production assets to `client/dist/` and proxies `/api` to `http://localhost:3001` during `npm run dev`.
- `tsconfig.json` — Client-specific TypeScript configuration.
- `src/main.tsx` — React 19 entry point.
- `src/App.tsx` — Router (`react-router-dom`), Framer Motion page transitions (`prefers-reduced-motion` aware), and session gate (`LoginPage` until `/api/me` succeeds).
- `src/index.css` — Tailwind CSS v4 tokens, light/dark themes, glassmorphism panels, dark-mode contrast rules, login title light-wave animation, and app-wide passing light sweep on buttons, bars, badges, active nav pill, and headings.
- `src/api.ts` — Typed fetch wrapper (`credentials: "include"`, `cache: "no-store"`, safe non-JSON error guard) using `import.meta.env.VITE_API_BASE` (defaults to `""` for same-origin production serving).
- `src/types.ts` — Re-exports `shared/types.ts` and defines UI/API response interfaces.
- `src/noteCheck.ts` — Client-side mirror of `server/note-check.ts` for instant feedback on reviewer override notes.
- `src/context/AppContext.tsx` — Holds `darkMode` (default `true`), `includeDemo` (default `false`), `dataVersion` (+ tab-focus auto-refresh), `toasts`, and auth state in React state only.
- `src/components/` — Reusable UI building blocks (`Layout`, `AboutButton`, `Logo`, `AnimatedBackground`, `LoginArt`, `DecisionBadge`, `StatusChips`, `EvidenceCards`, `TraceTimeline`, `CountUp`, `MotionButton`, `ToastHost`).
- `src/pages/` — All application views (see [`src/pages/README.md`](./src/pages/README.md)).

## Commands (run from project root)
```bash
npm run dev:client   # Vite dev server on http://localhost:5173 (proxies /api -> 3001)
npm run build        # Production build to client/dist/
npm run typecheck    # Checks server, shared, and client types
```

## Mistakes to Avoid
1. **No decision logic in React:** Never re-implement window/extension/conflict rules in `client/`. Always send inputs to the API and display the response.
2. **No browser storage:** Do not add `localStorage` or `sessionStorage` for theme, session, or toggles.
3. **Never override Tailwind `fixed` with unlayered `position: relative`:** Keep selectors like `.dd-login-tile:not(.fixed)` so fixed top-right controls stay anchored.
4. **Hard refresh after rebuilding:** Static files in `client/dist/` update on `npm run build`, so press `Ctrl + Shift + R` in the browser to load new CSS/JS.
5. **Respect reduced motion:** Guard every animation with `useReducedMotion()` or `@media (prefers-reduced-motion: reduce)`.
