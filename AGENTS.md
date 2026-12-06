<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Tournament management renders only inside the existing admin page, reusing the shared tournament panel; member tournament pages never mount creation or management controls.
- Football matches request fullscreen and best-effort landscape locking; a portrait gate suspends touch input when a mobile browser cannot lock orientation.
- Football simulation stays in plain TypeScript/Cannon, rendering in R3F and casual networking in one cleaned-up Broadcast/Presence hook; client snapshots must never write official tournament scores.
- Dev-only `window.__game` exposes live `state`, `input`, `connection`, and fixed-step `sim(seconds)` after entering a match; `[data-scene-ready]` marks loaded models for authenticated browser checks.
- Money is a single `transactions` ledger; balances are computed in SQL (`get_wallet_summary`) from validated rows only — never store or compute a balance client-side.
- Users cannot write transactions directly (no INSERT/UPDATE grants); withdrawals go through `request_withdrawal` and validation through admin-only `admin_set_transaction_status` — keeps credits tamper-proof.
- Admin checks use `has_role` on `user_roles`; never derive privileges from profile fields or metadata.
- Signed-in pages live under `src/routes/_authenticated/` (client-only gate) and read data with queryOptions in `src/lib/queries.ts`.
- AI calls go through `@lovable.dev/ai-gateway` inside `createServerFn` handlers that verify the admin with `has_role` first; model output is always passed through `normalizeDraft` (src/lib/surveys.ts) before use — keeps the browser key-free and AI output within the same limits as manual edits.
- Members submit survey answers only through `submit_survey_response` (validates answers, places and single participation in SQL, then creates the pending `sondage` credit); `findAnswerProblem` in src/lib/surveys.ts mirrors those checks for instant feedback — keep both in sync.
- Wallet top-ups (`depot`) start only through the `startMobileMoneyDeposit` server function (`start_deposit` then the operator via `getMobileMoneyProvider` in `src/lib/mobile-money.server.ts`) and are credited only by `syncDeposit` after the operator's own status API confirms the exact amount; operator callbacks under `/api/public/mobile-money/*` and the wallet's `refreshMyDeposits` only trigger that check; deposits are excluded from "gains" in `get_wallet_summary` — keeps operator keys server-side, forged callbacks harmless and deposits from inflating earnings.
