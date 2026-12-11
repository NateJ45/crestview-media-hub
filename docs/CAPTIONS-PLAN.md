# Live captions plan (2026-12-04)

Automatic captions for the sermon and the service. Built switched off: nothing runs until an
admin switches it on (docs/SWITCH.md "Live captions"). Code: `src/lib/captions.ts` (pure),
`src/lib/server/captions.ts` (D1, the model call), routes under `src/routes/captions/` and the
booth page `/my/captions`.

## Flow

1. A leader opens `/my/captions` on the booth computer, picks the input (`getUserMedia`, the desk
   feed), presses "Start captions". That opens one run (`caption_runs`, one live run at a time).
2. The browser turns the audio into 16 kHz mono WAV pieces of about 6 seconds, skips silent ones
   (so the model is not asked about silence), and POSTs each to `/captions/chunk`.
3. The Worker checks sign-in, `captions.run`, the switch, the run and the limits, then asks the
   existing Workers AI binding (`env.AI`, `@cf/openai/whisper-large-v3-turbo`). No other model,
   no key, no new binding. The audio is never stored and never logged: it lives in the request.
4. The text is cleaned (known silence "hallucinations" and repeats dropped) and added to
   `caption_lines`, a short rolling buffer.
5. Viewers poll `GET /captions/feed?after=<n>` about every 2 seconds and draw the new lines.

## Why not the sidecar

`workers/realtime` `/ws` has no sign-in and carries a counter only (docs/FEATURE-RULES.md "Live
Sunday mode"). Words must not go over it. Options were a signed socket or a token in the socket URL;
both need sidecar changes that collide with other sessions, and a poll of a tiny indexed query
is fast enough for captions (a line every few seconds). So captions ride the signed hub
endpoint and the sidecar is untouched. A later step may push the same counter nudge as live mode
to cut polling; it still must never carry text.

## Who may watch (the signed channel)

- Signed in with `live.follow`: `/captions/watch` and the feed, no token.
- Room screen or OBS, which cannot sign in: a link with a token (`?t=`), made by a leader
  (`captions.run`) on the booth page. HMAC with `LINK_SECRET`, its own domain string `cap1.`,
  kind (`watch` or `obs`), expiry (90 days) and a salt held in `caption_settings`. "Reset the
  links" swaps the salt and every old link stops. A token reads the feed only, never writes, and
  names nobody. Unset `LINK_SECRET` means token links are off (sign-in still works).
- The feed answers 404 while the switch is off or there is no run, so nothing leaks.

## Privacy

- No audio stored. No transcript stored beyond the live session: `caption_lines` is a buffer,
  trimmed to about 10 minutes while running and emptied when the run ends.
- "Keep the transcript" (a leader, per run) copies the lines into `caption_transcripts`
  (app-owned, archive never delete, leaders-only `captions.transcripts`, never search, never
  For you, never any other model). While a run is kept its lines are not trimmed, so pressing it keeps the last ten minutes
  and everything after; nothing is kept after the run ends.
- Prayers and children's names may be spoken, so a kept transcript never leaves leaders.
- Audit rows hold ids and counts only. Nothing logs audio or words.
- Limits like the worship reader: `perDay` model calls (counted in `caption_reads`, church day),
  `perRun` chunks, a minimum gap between pieces, a chunk size cap, and a timeout. Over a limit the booth
  says so calmly and viewers see "Captions paused", never red.

## Honest status

Every view says "Captions are automatic and may be wrong." (booth, watch, OBS).

## Capabilities

`captions.run` (coordinator, admin): start, stop, keep, make links. `captions.switch` (admin).
`captions.transcripts` (coordinator, admin): read kept transcripts. Viewers use `live.follow`.

## Views

- `/captions/watch`: full screen, large text from the Large text setting upward, high contrast
  (always dark, light text), reduced motion honoured (no scrolling animation), last few lines.
- `/captions/obs`: transparent background, bottom-aligned, outlined text, no chrome.
- `/my/captions`: booth control with level meter, status, links, kept transcripts.

## Tested with

Placeholder audio (a generated WAV) and a fake AI in specs. Never real speech.
