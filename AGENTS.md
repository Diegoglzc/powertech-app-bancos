# Project rules

- Module access rules (which modules a non-admin may open) live in `src/lib/moduleAccess.ts`; the main menu and tests read them from there, and admin-only module routes carry `requireAdmin` in `src/App.tsx`. Why: one source for the rule, enforced on both the menu and direct URLs.
- Keep Vitest on a major compatible with the installed Vite major (Vitest 3 with Vite 5). Why: newer Vitest fails to start against Vite 5.
- Non-admin writes in Sistema Bancario are granted in RLS through `public.is_approved_user()`, one policy per table and command; deletes of accounts, banks and recurring charges stay on `has_role(..., 'admin')`. Why: a signed-up but unapproved account must never write bank data.
- Nothing a regular user does inside the app waits on admin approval; `recurring_charges.is_approved` and `created_by` are deprecated and unused. Why: the owner rejected the approval step so the admin is not a bottleneck.
- Balance math for editing a movement lives in `src/lib/movementBalance.ts` with its test. Why: one tested place for the no-negative-balance rule.
