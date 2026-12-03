# Security review, December 2026

Reviewed on 2026-12-03, after the repository went public, as someone who has the source and
wants a volunteer's details, a way in, or a way to write to the rota. Scope: sign-in
(`auth.ts`, `auth-instance.ts`, `signin-code.ts`, `sign-in-access.ts`, limits, sessions,
passkeys, shared computers), every `+page.server.ts`, `+server.ts` and form action under
`(admin)`, `(team)`, `worship`, `api` and the root endpoints, signed tokens (`go-links.ts`,
`calendar-feed.ts`, `sheet.ts`), public endpoints, uploads and file serving, search and the AI
paths, and redirects. Security headers, Turnstile and `wrangler.jsonc` were handled in
separate pieces of work at the same time and are not covered here.

## Fixed in this review

| Severity | Where                                                                               | Risk                                                                                                                                                                                                                                                 | Fix                                                                                                                                     |
| -------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| High     | `src/routes/(team)/my/check-in/+page.server.ts`, `my/problem/+page.server.ts`       | The form actions checked only that in-app forms were switched on, not who was asking. Layout loads never run for a form POST, so a visitor who was not signed in, or church staff off the rota, could send the Sheet a check-in or a problem report. | Each action calls `requireRole(locals, 'volunteer', url)` first and takes the person from it.                                           |
| Medium   | `src/lib/server/access.ts` `safeNext`                                               | A sign-in `next` path holding a tab or newline passed the check, and browsers drop those characters, so the path could become an address on another site after a real sign-in.                                                                       | Control characters and any backslash send the person to the default page instead. Tests in `access.spec.ts`.                            |
| Medium   | `src/routes/(team)/wiki/[...slug]/+page.server.ts`                                  | A course lesson opened at `/wiki/<slug>` skipped the course's audience rule, so someone the course was not open to (or anyone, for a course not yet live) could read its lesson text by address.                                                     | A lesson opens only when `liveCourseFor` (the `courseVisibleTo` rule `/my/learn` uses) allows its course; guide editors still reach it. |
| Low      | `src/routes/(team)/my/cant-make-it/+page.server.ts`, `my/checklist/+page.server.ts` | The same missing guard on two more actions. Nothing could be written (no jobs match a non-rota name), but they relied on that by accident.                                                                                                           | Both call `requireRole` first.                                                                                                          |

Tests: `src/lib/server/route-guards.spec.ts` (each action refuses a visitor who is not signed
in before anything is sent, sends church staff to their own page, still lets a volunteer
through; course lessons follow their course).

## Open, with a plan

None of these lets someone read a volunteer's details or change the rota.

| Severity | Area                               | Risk                                                                                                                                                                                   | Plan                                                                                                                                   |
| -------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Low      | `/api/worship-docs`                | The body is read whole before the signature is checked (the other signed endpoints cap it first). Worst case is a wasted request, not a write.                                         | Read the text with a cap sized for the largest real order of worship, then verify, as `/api/hook` does.                                |
| Low      | Signed Sheet messages (`sheet.ts`) | One `SHEET_SECRET` signs both directions and every endpoint; they are told apart by the payload's `event` or `action`, and a message stays valid for five minutes with no one-time id. | At the next contract bump, add a per-endpoint prefix to the signed text and remember recent signatures for the window.                 |
| Low      | Sign-in codes                      | The wrong-try count starts again with each new email. The per-address email limit keeps the odds of guessing a code very small, and the person would see every email.                  | Keep the wrong-try count for the hour rather than per code; the edge rate rule in `docs/DOMAIN.md` adds a network limit in front.      |
| Low      | Document library PDFs              | PDFs and pictures open inline on the hub's own address. Uploads are leaders only and the types are checked from the bytes.                                                             | Add `Content-Security-Policy: sandbox` to library file responses, as guide SVGs already have, together with the security-headers work. |
| Low      | Better Auth's own account routes   | A signed-in person can change the `name` and `image` stored on their own account row. The hub never reads either: names come from the Roster on every request.                         | Switch those routes off in `OFF_PATHS` next time `auth.ts` changes, with a test.                                                       |
| Info     | Old address                        | The `workers.dev` address and preview URLs reach the Worker without the edge rules planned for the church address.                                                                     | `docs/DOMAIN.md` "After the switch: edge protection": `workers_dev` and `preview_urls` off after the settling period.                  |

## Checked and fine

- Sign-in: one answer for every address, codes hashed, single use, 10 minutes, 5 tries,
  limits per address and per network kept in D1 by hash; the session is re-checked against
  the Roster on every request; shared-computer sessions end at 12 hours and refuse passkeys;
  passkeys are bound to the host; magic-link callbacks are limited to trusted origins.
- Every admin, team, worship and API handler (about 110 actions and 70 endpoints) calls
  `requireCan`, `requireRole` or a wrapper that does, apart from the four fixed above. The
  person always comes from `locals`; record ids from a request are checked against the
  caller's scope (live flags, avatars and staff photos, library files, worship files,
  calendar, social cards).
- Signed tokens: HMAC-SHA256 compared with `crypto.subtle.verify`, expiry checked, separate
  domains for `/go` (`go1.`) and the calendar (`cal1.` plus a per-person salt); `/go/cant`
  acts only on POST and `/go/confirm` ignores automatic GETs; `/api/pull` compares a hash of
  its bearer secret.
- Public endpoints write nothing before the caller is verified; `/try` has its trap field and
  limits.
- Uploads: types decided from the bytes; media is JPEG, PNG, WebP and MP4 only; guide SVGs are
  served with a sandbox policy; every response says `nosniff`; library downloads carry a
  cleaned file name.
- Search: every read of `search_units` goes through `visibleUnit`.
- Redirects: `hub-return.ts` only returns hub paths; the preview refusal stays on the same
  origin.

## CodeQL first scan (2026-12-03): 17 alerts

Each alert was read in context. Two were real (small), one was a test bug, the rest are false
positives and were dismissed in GitHub with a one-line reason.

| Alert(s)   | Rule                                                    | Where                                                           | Outcome                                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4          | biased-cryptographic-random                             | `newSlug` in `announcements.ts`                                 | Fixed. `byte % alphabet` favoured early letters. A slug is a public anchor, not a secret, so the risk was low, but it now uses rejection sampling. Test: `announcements-slug.spec.ts`.                                      |
| 6          | double-escaping                                         | `decode` in `editor/rich/paste.ts`                              | Fixed. `&amp;` was decoded before `&lt;`, so pasted `&amp;lt;` became `<`. The output was still escaped afterwards, so no HTML reached the page, but the text was wrong. `&amp;` now decodes last. Test in `paste.spec.ts`. |
| 1          | useless-regexp-character-escape                         | `needs-you-render.spec.ts`                                      | Fixed. `\s` in a template string is just `s`, so the test pattern was weaker than intended. Now `\s`.                                                                                                                       |
| 15         | incomplete-multi-character-sanitization                 | `paste.ts` `textOf`                                             | Dismissed. The tag-stripped text is only compared with bullet and number patterns; anything written back goes through `esc`.                                                                                                |
| 13, 16, 17 | incomplete-multi-character-sanitization                 | `editor/markdown.ts`, `editor/rich/view.ts` (a details summary) | Dismissed. The result is plain text in an input or Markdown summary; it is rendered as text, never `{@html}`.                                                                                                               |
| 14         | incomplete-multi-character-sanitization                 | `roundtrip-live.spec.ts`                                        | Dismissed. Test helper that normalises HTML for comparison.                                                                                                                                                                 |
| 5, 11, 12  | bad-tag-filter, incomplete-multi-character-sanitization | `scripts/ui-budget-lib.mjs`                                     | Dismissed. A dev script that counts raw controls in our own source files; nothing is rendered or trusted.                                                                                                                   |
| 10         | incomplete-sanitization                                 | `editor/rich/serialize.ts`                                      | Dismissed. A deliberate first-match replace of the colon in `https://` so it stays literal text in Markdown.                                                                                                                |
| 7, 8, 9    | incomplete-sanitization                                 | `scripts/*-import.mjs` `quote`                                  | Dismissed. Operator-run import scripts quoting their own local paths for the shell; no remote input.                                                                                                                        |
| 2, 3       | incomplete-url-substring-sanitization                   | `content/learn.spec.ts`                                         | Dismissed. A test asserting on our own link list; not a security check.                                                                                                                                                     |

## Dependency majors (2026-12-03)

- `@sveltejs/adapter-cloudflare` 9: adopted (the adapter sets the Worker entry, so `main` left `wrangler.jsonc`).
- `typescript` 7: not adopted. SvelteKit and svelte-check stop with `typescript_compiler_api_missing` because TypeScript 7 has no JavaScript compiler API. Dependabot ignores TypeScript majors until they support it.
