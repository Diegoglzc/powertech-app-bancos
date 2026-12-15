# Project rules

- Module access rules (which modules a non-admin may open) live in `src/lib/moduleAccess.ts`; the main menu and tests read them from there, and admin-only module routes carry `requireAdmin` in `src/App.tsx`. Why: one source for the rule, enforced on both the menu and direct URLs.
- Keep Vitest on a major compatible with the installed Vite major (Vitest 3 with Vite 5). Why: newer Vitest fails to start against Vite 5.
