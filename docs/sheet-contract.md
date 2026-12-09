# Sheet contract v1.18: the rota Sheet and the Media hub app

> **Retired 2026-12-09.** The hub is the rota master and nothing speaks this contract any more: nothing fetches the Sheet and nothing calls the script. This file is kept as a record. The action and snapshot shapes live on in `src/lib/rota-types.ts` and the hub answers the actions itself (`callAction`, `hubAvAction`, `hubCreativeAction`). `POST /api/worship-docs`, the last signed route, was removed 2026-12-09 (orders arrive by Resend inbound or "Add a file"), and `SHEET_SECRET` is read by nothing. The body below describes the old design.

The rota Google Sheet is the master. The Apps Script project "Rota Emails" (`crestview-church/AV Rota/modules/site.gs`) serves it to this app; the app mirrors it in D1 and writes back only through the actions below. A copy of this file lives in `AV Rota/SHEET-CONTRACT.md`; change both together and bump `contract`.

Revisions: **1.1 (2026-11-21)** adds the action `notifyEnquiry` and the reason `limited`. **1.2 (2026-11-21)** adds the hub's link builder `POST /api/links` (section "Links"), not called by the Sheet today. **1.3 (2026-11-21)** adds the dormant form actions `checkIn`, `trainingUpdate` and `reportProblem`, the Script properties `SITE_FORMS` and `SITE_FORMS_TEST` and the payload flag `silent` (section "Form actions"). **1.4 (2026-11-22)** adds the optional `code` to `sendSignIn` (the 6-digit sign-in code, put in the same email as the link). **1.5 (2026-11-22)** adds the hub endpoint `POST /api/worship-docs` (section "Worship documents"), called by the Sheet's Gmail import. **1.6 (2026-11-22)** adds the hub endpoint `POST /api/emails` (section "Emails"): the hub builds the short emails with the words coordinators edit in the hub; called only by the script's dormant preview functions today. **1.7 (2026-11-23)** adds two optional whole-Sunday slots, `photo` and `video`, for the Creative team (section "Creative slots"): optional Schedule and Training columns found by header, the snapshot fields `creativeSlots` and `trainingJobs`, and `photo` / `video` as values of the `setSlot` slot and `setTraining` job. **1.8 (2026-12-02)** adds four coordinator-only actions, `setRosterField`, `addRosterPerson`, `setSetupValue` and `addSpecialService` (section "Roster and Setup actions"), and the optional `rota` in the answer to `addRosterPerson`. **1.9 (2026-12-02)** adds three coordinator-only Draft Rota actions, `setDraftCell`, `fillDraft` and `applyDraft` (section "Draft Rota actions"), the logs `checkins`, `trainings` and `availability`, and the snapshot field `draftMeta`. **1.10 (2026-12-03)** adds Roster column S "Creative rota" as the snapshot field `people[].creativeRota` and the `setRosterField` field `creativeRota`, and changes who the Photo and Video pick lists offer (section "Creative slots"). **1.11 (2026-12-04)** adds `Photos` and `Video` to the `notifyEnquiry` job words and its optional `jobs` (every ticked job, same words), `shadow` (the Sunday to shadow, in words) and `question` (as typed, line breaks kept, up to 500 characters); the email shows each as a row only when given. **1.12 (2026-12-06)** adds Roster column T "Guardian" (a rota name or an email address) as the optional snapshot field `people[].guardian`, the `setRosterField` field `guardian`, and the rule that a person with a blank Roster H and a Guardian gets their emails through the guardian (section "Guardian"). **1.13 (2026-12-06)** adds the optional `child` to `sendSignIn` (a first name; the email is then worded for a guardian signing a child in; section "Guardian"). **1.14 (2026-12-06)** adds the stopgap action `sendTeamMail` (`"app"`: one hub-built email to one address, named "Crestview Media, Creative team", off unless Script property `SITE_TEAM_MAIL` = `on`, test mode `SITE_TEAM_MAIL_TEST`, at most 20 an hour and 40 a day; section "Team email"). **1.15 (2026-12-06)** adds the Script property `CREATIVE_IN_HUB` (exactly `on`): the Creative rota moves into the hub, the script stops reading Roster S, Schedule L:M (Photo, Video) and Training G:H (Photo, Video) for every email, reminder, invite, digest, thank-you and pick list, `setSlot` / `setTraining` for `photo` / `video` and `setRosterField creativeRota` answer the new reason `moved`, `cantMakeIt` leaves Photo and Video alone and accepts an `expected` that is only the AV jobs (possibly empty), and the snapshot keeps sending those columns read only (section "Creative rota in the hub"). **1.16 (2026-12-08)** adds the hub endpoint `POST /api/mail-prefs` (section "Email choices"). **1.17 (2026-12-08)** adds `people[].getsRota`, `silent` on `cantMakeIt` and the action `leaderAlert` (section "Leader alerts and Gets rota"). **1.18 (2026-12-08)** adds the Script property `AV_IN_HUB` (exactly `on`): the AV rota moves into the hub (section "AV rota in the hub"). All additive, so the snapshot still says `"contract": 1` (see Versioning).

## Transport and signing

Apps Script web apps cannot read request headers, so the signature travels in the body or query.

- HMAC key: the secret string itself as UTF-8 bytes (do not hex-decode it), which is what `computeHmacSha256Signature(value, key)` does with a string key.
- Shared secret: Script property `SITE_SECRET` = Wrangler secret `SHEET_SECRET` (32+ random bytes, hex). Never in a repo.
- `sig = hex(HMAC_SHA256(secret, ts + "." + payload))`, where `ts` is Unix milliseconds as a string and `payload` is the exact JSON string sent. Reject when `|now - ts| > 300000` or the signature does not match (constant-time compare). Apps Script: `Utilities.computeHmacSha256Signature(ts + '.' + payload, secret, Utilities.Charset.UTF_8)`, bytes to lowercase hex; the message is UTF-8 too.
- **Read (app to Sheet):** `GET <webapp>/exec?ts=<ts>&payload=<urlencoded {"op":"snapshot"}>&sig=<sig>` returns the snapshot JSON. Since 2026-12-09, with both rotas in the hub, the app sends this read only from the Schedule check (`/admin/rota-check`) or while the Worker secret `SHEET_PULL` is `on`; the 5-minute pull starts from the hub's own copy instead.
- **Write (app to Sheet):** `POST <webapp>/exec`, body `{"ts":"...","payload":"<action JSON string>","sig":"..."}`, content type `text/plain` (avoids a CORS-style preflight path in Apps Script). Returns a result JSON.
- **Changed (Sheet to app):** `POST https://<hub>/api/hook`, same body shape, **content type `application/json`** (the app refuses text/plain or a missing type: SvelteKit treats those as cross-site form posts; in Apps Script use `UrlFetchApp.fetch(url, {method: "post", contentType: "application/json", payload: body, muteHttpExceptions: true})`), payload `{"event":"changed","reason":"onEdit|form|action|manual","version":"<v>"}`. The app answers 204 and pulls a fresh snapshot.
- Apps Script answers through a 302 to `script.googleusercontent.com`; fetch with `redirect: "follow"`. A POST still runs once.
- Errors come back as `{"ok":false,"reason":"<code>","message":"..."}` with HTTP 200 (Apps Script cannot set status codes). Reasons: `bad_signature`, `expired`, `unknown_action`, `invalid`, `stale`, `not_found`, `locked`, `forbidden`, `limited`, `error`.

## Snapshot (`op: "snapshot"`)

```jsonc
{
	"contract": 1,
	"version": "2026-11-21T14:05:12.345Z#a1b2c3", // pulledAt + short hash of the data; changes when anything changes
	"pulledAt": "2026-11-21T14:05:12.345Z",
	"setup": {
		"services": [
			{ "name": "Traditional", "short": "Trad", "before": "9:30", "after": "11:00" },
			{ "name": "Contemporary", "short": "Contemp", "before": "11:00", "after": "9:00" }
		],
		"swapDate": "2026-11-29", // Setup C7, or null
		"coordinators": "Nathan, Josh and Leslie", // Setup C10 text
		"specials": [{ "service": "Christmas Eve", "when": "Dec 24", "times": "5:00 pm" }] // Setup H4:J12
	},
	"people": [
		{
			"rota": "Pat", // Roster A, unique key
			"full": "Pat Example", // Roster B
			"status": "On rota", // Roster C
			"email": "pat@example.com", // Roster H (app shows it to coordinators only)
			"services": "Both", // Roster K, one of choices.services
			"maxPerMonth": "3", // Roster L, one of choices.maxPerMonth
			"best": "Email", // Roster M, one of choices.contact
			"prefs": { "never": "", "notRunning": "", "with": "", "notWith": "", "fav": "" }, // Roster N:R
			"guardian": "", // 1.12: Roster T "Guardian": a Roster rota name (a team-member guardian) or an email address (a guardian not on the team), "" when blank; the key is absent when the Sheet has no Guardian column (read as ""). Never shown to volunteers
			"creativeRota": false, // 1.10: Roster S is "Yes" (can be put on Photo / Video, whatever C says); an older snapshot has none, read it as false
			"until": null, // Roster J as yyyy-MM-dd, or null
			"colour": "#DCEBF7" // PERSON colour by Roster order
		}
	],
	"services": [
		{
			"id": "2026-11-29", // rowIds_: plain date for the first row that day, then "2026-12-24#2"
			"date": "2026-11-29",
			"special": false, // isSpecial_
			"note": "", // Schedule I
			"slots": {
				"tradStream": "Morgan",
				"tradSound": "Pat",
				"tradPro": "",
				"tradCamera": "Lee",
				"contSound": "Jordan",
				"contPro": "—"
				// 1.7, only when the Sheet has the columns: "photo": "Sam", "video": "" (one person, both services)
			}, // B..G; "" = NEEDED, "—" = not needed
			"away": ["Sam"], // Schedule H split on commas
			"standby": "Robin", // Schedule J
			"learning": "Alex" // Schedule K
		}
	],
	"training": [
		{
			"name": "Pat Example",
			"camera": "Not trained",
			"sound": "Trained",
			"pro": "Training",
			"stream": "Not trained",
			"note": ""
			// 1.7, only when the Training tab has the columns: "photo": "Trained", "video": "Not trained"
		}
	], // Training A:F
	"checklists": [
		{
			"service": "Traditional",
			"role": "Sound",
			"minutes": 45,
			"steps": ["Turn on the desk", "..."],
			"link": ""
		}
	], // Checklists rows 4+
	"draft": [
		/* same shape as services, from Draft Rota (no Photo or Video); 1.9: coordinators edit it with setDraftCell */
	],
	"logs": {
		// newest first, at most 50 each
		"problems": [
			{
				"submitted": "...",
				"day": "...",
				"service": "...",
				"what": "...",
				"livestream": "...",
				"name": "..."
			}
		],
		"joins": [
			{ "submitted": "...", "name": "...", "rota": "...", "services": "...", "note": "..." }
		],
		"swaps": [{ "submitted": "...", "name": "...", "date": "...", "freed": "...", "note": "..." }],
		"changes": [
			{ "when": "...", "date": "...", "job": "...", "was": "...", "now": "...", "by": "..." }
		],
		// 1.9 (an older Sheet sends none of these three; the app reads a missing one as empty):
		"checkins": [
			{
				"submitted": "...",
				"name": "...",
				"away": "...",
				"services": "...",
				"often": "...",
				"contact": "...",
				"note": "...",
				"later": "..."
			}
		], // Check-in Log; its Phone column (G) is never sent
		"trainings": [
			{
				"submitted": "...",
				"name": "...",
				"camera": "...",
				"sound": "...",
				"pro": "...",
				"stream": "...",
				"note": "..."
			}
		], // Training Log
		"availability": [{ "submitted": "...", "name": "...", "dates": "..." }] // Availability Log
	},
	// 1.9, the Draft Rota's side facts: DRAFT_FILLED_AT, "Apply until" (N36), "Still open" (M39:P100)
	"draftMeta": {
		"filledAt": "2026-12-02T21:00:00.000Z", // or null
		"until": "2027-01-31", // or null
		"open": [
			{ "day": "Sun Jan 3", "service": "Traditional", "job": "Camera", "why": "Nobody free" }
		]
	},
	"choices": {
		// the Sheet's own dropdown lists, so the app offers exactly the same values
		"services": [
			"Both",
			"Traditional",
			"Contemporary",
			"Traditional, Contemporary backup",
			"Contemporary, Traditional backup"
		],
		"maxPerMonth": ["1", "2", "3", "4", "5"],
		"contact": ["Phone call", "Text message", "Email"],
		"training": ["Trained", "Training", "Not trained"],
		"slots": { "tradStream": ["—", "Morgan", "..."], "...": [] } // per job: rota names allowed by the Schedule dropdown; 1.7: "photo" and "video" when the Sheet has them ("—" then, in Roster order, 1.10: everyone On rota, everyone with `creativeRota`, and anyone whose Training mark for that job is Training or Trained)
	},
	// 1.7, each present ONLY when the Sheet has those columns (an older Sheet sends neither):
	"creativeSlots": ["photo", "video"], // the whole-Sunday slots that exist; the app shows only these
	"trainingJobs": ["camera", "sound", "pro", "stream", "photo", "video"] // the Training jobs setTraining may name
}
```

Phone numbers (Roster E:G) and Roster I notes are never sent.

## Actions (POST payloads)

Every action carries `"by"`: the signed-in person's rota name (or `"app"` for the three mail actions, `sendSignIn`, `notifyEnquiry` and `sendTeamMail`). The script checks permissions again: coordinators are the names in Setup C10; everyone else may only change their own things.

| action                                    | fields                                                                                                                                                                                                                                                                                     | who                                           | writes                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setSlot`                                 | `id`, `slot` (one of the six keys, or `photo` / `video` when the snapshot has them), `value` (a name, `""` or `"—"`), `expected`                                                                                                                                                           | coordinator                                   | Schedule B..G of row `id`                                                                                                                                                                                                                                                                                                                                                         |
| `setNote`                                 | `id`, `value`, `expected`                                                                                                                                                                                                                                                                  | coordinator                                   | Schedule I                                                                                                                                                                                                                                                                                                                                                                        |
| `setStandby` / `setLearning`              | `id`, `value`, `expected`                                                                                                                                                                                                                                                                  | coordinator                                   | Schedule J / K                                                                                                                                                                                                                                                                                                                                                                    |
| `setAway`                                 | `id`, `person`, `away: true/false`                                                                                                                                                                                                                                                         | coordinator, or `person == by`                | Schedule H (adds or removes one name)                                                                                                                                                                                                                                                                                                                                             |
| `cantMakeIt`                              | `id`, `note?`                                                                                                                                                                                                                                                                              | `by` (themself)                               | same as the swap form: clears `by`'s job cells on that row, adds them to Away, appends a Swap Log row, emails cover suggestions as `onSwapSubmit` does                                                                                                                                                                                                                            |
| `setMyWishes`                             | `services?`, `maxPerMonth?`, `best?`, `prefs?`                                                                                                                                                                                                                                             | `by` (themself), or coordinator with `person` | Roster K:M and N:R of that person, values from `choices`                                                                                                                                                                                                                                                                                                                          |
| `setTraining`                             | `name`, `job` (`camera`, `sound`, `pro`, `stream`, or `photo` / `video` when `trainingJobs` lists them), `value`, `expected`                                                                                                                                                               | coordinator                                   | Training B:E                                                                                                                                                                                                                                                                                                                                                                      |
| `setRosterField`                          | `name` (rota name), `field` (`status`, `until`, `email`, `services`, `maxPerMonth`, `creativeRota`, `guardian`), `value`, `expected`                                                                                                                                                       | coordinator                                   | Roster C, J, H, K, L, S or T of that row (1.8; S in 1.10; T in 1.12)                                                                                                                                                                                                                                                                                                              |
| `addRosterPerson`                         | `name` (full name), `email` (optional when `guardian` is given, 1.12), `guardian?` (1.12), `rota?`, `services?`, `status?`                                                                                                                                                                 | coordinator                                   | one new Roster row, and a Training row if On rota (1.8)                                                                                                                                                                                                                                                                                                                           |
| `setSetupValue`                           | `key` (`service1Name`, `service1Before`, `service1After`, `service2Name`, `service2Before`, `service2After`, `swapDate`), `value`, `expected`                                                                                                                                              | coordinator                                   | Setup C5:C6, E5:F6 or C7 (1.8)                                                                                                                                                                                                                                                                                                                                                    |
| `addSpecialService`                       | `date`, `name`, `times?`, `service?` (0 or 1)                                                                                                                                                                                                                                              | coordinator                                   | extra Schedule row(s), through `addSpecialService` (1.8)                                                                                                                                                                                                                                                                                                                          |
| `setDraftCell`, `fillDraft`, `applyDraft` | see "Draft Rota actions"                                                                                                                                                                                                                                                                   | coordinator                                   | Draft Rota B..G, J, K; or run `fillDraftRota` / `applyDraftRota` (1.9)                                                                                                                                                                                                                                                                                                            |
| `sendSignIn`                              | `email`, `url`, `code?` (6 digits), `child?` (1.13)                                                                                                                                                                                                                                        | `"app"`                                       | nothing in the Sheet; MailApp sends ONE sign-in email to `email` (any address the hub asks for since 1.10: the hub decides who may sign in, and 1.12 guardian-only addresses need nothing more): the link, and with `code` also the code to type (HTML and plain text; a code that is not 6 digits is `invalid`)                                                                  |
| `notifyEnquiry`                           | `name`, `contact` (an email address or a phone number), `job` (`Not sure yet`, `Sound`, `ProPresenter`, `Stream`, `Camera`, `Photos`, `Video`: the first pick), `jobs?` (every pick, same words; 1.11), `shadow?` (Sunday in words; 1.11), `question?` (1.11), `when?` (ISO time), `note?` | `"app"`                                       | nothing in the Sheet; MailApp sends one "would like to try a Sunday" email to the coordinators (Setup C10 names, Roster emails: the Join form email's recipients), with a link to the hub's `/admin` and the Join the team form link. At most 6 an hour, then `{ok:false, reason:"limited"}`. Script property `SITE_ENQUIRY_TEST` = `yes` sends it to the script's `TEST_TO` only |
| `sendTeamMail`                            | `to` (one address), `subject` (one line, up to 150), `text` (up to 20,000), `html` (up to 100,000) (1.14)                                                                                                                                                                                  | `"app"`                                       | nothing in the Sheet; MailApp sends ONE email, exactly as built, to `to`, named "Crestview Media, Creative team". Off unless `SITE_TEAM_MAIL` = `on`; at most 20 an hour and 40 a day; see "Team email"                                                                                                                                                                           |

Rules for every write:

- Runs inside `withLock_`; reads the current value first; if `expected` is given and differs, returns `{ok:false, reason:"stale", current}`.
- Values must be in `choices`; anything else is `invalid`. Never writes formula tabs, logs other than the Change Log and Swap Log, Checklists, any Draft Rota cell except the ones `setDraftCell` names (1.9), or any Setup cell except the ones `setSetupValue` names (1.8).
- Each cell change appends a Change Log row (`by` + " (app)") the way `onEdit` does, then calls `site_notify_("action")`.
- Success: `{ok:true, version}`.

`sendSignIn`, `notifyEnquiry` and `sendTeamMail` write no cell, so they append no Change Log row and send no "changed" event. `notifyEnquiry` runs under the lock (its hourly count is a Script property) and can answer `locked`; a failed send answers `error`. The app treats any refusal as "email not sent" and keeps the enquiry on `/admin`.

## Roster and Setup actions (1.8)

Coordinators change the Roster and a few Setup cells from the hub, so nobody has to open the Sheet. Same rules as the other writes: `withLock_`, `expected` gives `stale` (with `current`), a bad value gives `invalid`, each changed cell is a Change Log row (`by` + " (app)"), then `site_notify_`. `by` must be a name in Setup C10.

- **`setRosterField`.** `name` is the rota name (Roster A). `status` is `On rota` or `Not on rota` (C). `until` is the last date on the rota, `yyyy-MM-dd` or `""` to clear (J; `expected` is the same key). `email` is one or more addresses (H; refused when another row already has one). `services` is a value of `choices.services` or `""` (K). `maxPerMonth` is `1` to `5` or `""` (L). `creativeRota` is `Yes` or `""` (S, 1.10; anything else is `invalid`: "creativeRota must be Yes or blank"). Moving someone to `On rota` also sets D (gets rota) to `Yes` if it was blank and adds their Training row (every job `Not trained`) if the full name is not there, or answers `full` when the Training tab has no room (nothing written). Setting `creativeRota` to `Yes` (2026-12-06) also adds their Training row the same way, so Photo and Video training can be recorded for someone off the AV rota; it never touches C or D. The Monday housekeeping (`syncTrainingRows`) adds a missing row for anyone On rota or on the Creative rota. `guardian` (T, 1.12) is `""`, another person's rota name on the Roster (never the row's own) or one email address; anything else is `invalid`, and a Sheet with no Guardian column answers `invalid` ("the Roster has no Guardian column yet"). Never a phone (E:G), the notes (I) or a deleted row.
- **`addRosterPerson`.** Writes the first Roster row with a blank rota name: A rota name (`rota` if given and free, else the first name, else "First L", as the Join form), B full name, C status (default `Not on rota`), D `Yes` only when On rota, H email, K services (default `Both`). Refuses (`invalid`) a full name, rota name or email already on the Roster; answers `full` when there is no free row. On rota adds the Training row as above. The answer carries `rota`, the name it settled on.
- **`setSetupValue`.** Only the two services' name, time before and time after the swap date (Setup C, E, F of rows 5 and 6) and the swap date (C7). A time reads like `9:30` or `11:00 am` and is stored as text. A name is 1 to 30 letters, numbers, spaces, `'&.-`, never a comma, never equal to the other service's, and a rename is refused while a Roster services value still uses the old name. **Never** C9 (This Sunday), C10 (coordinators: who may sign in), C12 (extra recipients: who gets coordinator emails), the short names or the specials table: those stay Sheet-only.
- **`addSpecialService`.** `date` (`yyyy-MM-dd`, not past), `name` (no comma), `times` (e.g. `7 pm, 8:30 pm`, blank on a weekday means "time to be confirmed"; a Sunday needs one and an existing Sunday row), `service` 0 or 1 (whose jobs are open). One `addSpecialService` (weekly_email.gs) call per time, the function the Sheet's own tools use, after every time has been checked; the same date, name and time again changes nothing.

## Draft Rota actions (1.9)

Coordinators make, change and copy the draft from the hub (`/admin/draft`), so nobody opens the Sheet for it. All three are coordinator-only (`by` in Setup C10) and run inside `withLock_` like every write; a busy lock answers `locked`. They are the ONLY way the app starts a script function, and each starts exactly one named function with a checked argument: there is no action that runs a function by name.

| action         | fields                                                                                                           | writes                                                                                                                                                                                                                                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setDraftCell` | `id` (a `draft` row id), `slot` (one of the six service slot keys, `standby` or `learning`), `value`, `expected` | one Draft Rota cell: B..G, J or K of that row. Same value lists as the Schedule (`choices.slots`, or `—` and `choices.people` for standby and learning); `stale` with `current`; a Change Log row "Draft: Traditional Sound". Never A (date), H (away), I (note), the tally (M4:P34), "Apply until" (N36) or "Still open" |
| `fillDraft`    | `weeks?` (a whole number 1 to 80; absent = to the end of next year)                                              | `fillDraftRota(weeks)`: rewrites the Draft Rota tab, its tally and "Still open", sets `DRAFT_FILLED_AT`. The Schedule is not touched. One Change Log row "Draft Rota: New draft: N services, M still open"                                                                                                                |
| `applyDraft`   | `until?` (`yyyy-MM-dd`; absent = Draft N36, blank there = the whole draft)                                       | `applyDraftRota(until)`: copies jobs, Standby and Learning into BLANK Schedule cells only, matching rows by date and note and re-checking away, the Roster and the same row (as the Sheet's own menu run). One Change Log row per cell written (`was` blank). Answers `not_found` when there is no Draft Rota tab         |

The answer is `{ok:true, version}` like the other writes; the app reads the result (new draft, still open, what was filled) from the next snapshot's `draft`, `draftMeta` and Schedule. A long `fillDraft` may outlast the app's connection: the script still finishes and `site_notify_` tells the app.

## Creative slots (Photo and Video, 1.7)

The Creative team's two Sunday jobs. Each is ONE person for the whole Sunday, both services, so they are not tied to Traditional or Contemporary. Both are optional, so the script and the app keep working on a Sheet that has neither.

- **Where.** Schedule columns with the headers `Photo` and `Video` in row 4, after column K (the script finds them by header text, never by letter), and Training columns with the same headers in row 4, after column F. A missing column is simply absent: no snapshot key, no email line, no invite, and `setSlot` / `setTraining` for it answer `invalid`.
- **Snapshot.** `services[].slots` gains `photo` and `video` (and `training[]` gains `photo` and `video`) only for a column that exists. `creativeSlots` lists the slot columns that exist (`["photo", "video"]`, either or both); `trainingJobs` lists the Training jobs the Sheet tracks (the four, plus `photo` / `video` for a Training column that exists). The app shows a slot only when `creativeSlots` names it, and never sends `setTraining` for a job `trainingJobs` does not list. An older snapshot with none of these parses as before. `choices.slots.photo` / `.video` are `"—"` then (1.10) every person who is On rota, has `creativeRota`, or has Training or Trained for that job in the Training tab, in Roster order. Roster S "Creative rota" (Yes or blank) means the person can be put on Photo or Video and gets the Creative-shaped Sunday emails, whatever Roster C says; C now means "on the AV rota". `setSlot` for `photo` / `video` accepts exactly the names in that list.
- **Empty means nobody.** An empty `photo` or `video` is not "needed": it is never a gap or an open job, never counted in needed or open totals and never asked for cover. `"—"` has no special meaning for them.
- **Writes.** `setSlot` and `setTraining` as for the other columns (`expected`, the lock, a Change Log row named `Photo` or `Video`). `cantMakeIt` also clears the person's `photo` / `video` cell on that row, names it in the coordinators' cover email (no automatic cover suggestions: it says "find cover yourselves"), and adds the person to Away as before.
- **Emails and invites (script).** Listed only when the column exists and the cell is filled: a "Photo (both services): Sam" line under the Wednesday email's service cards, a line in the person's Friday reminder (a Photo-only person gets a reminder too, with no setup checklist), and one new calendar event "Crestview AV: Photo (both services)" for someone with no other job that row. A person who already has a job event keeps it exactly as it is.

## Creative rota in the hub (1.15)

The hub becomes the only keeper of the Creative rota (the hub's `docs/CREATIVE-SPLIT-PLAN.md` step 5): who is on it (Roster S), Photo and Video on each Sunday (Schedule L:M, the `Photo` and `Video` columns found by header) and the Photo and Video training marks (Training G:H). The AV rota is untouched. One Script property switches the script's side, `CREATIVE_IN_HUB` = `on` (exactly; absent or anything else = off, today's behaviour, unchanged). The hub has its own switch (Worker secret `CREATIVE_IN_HUB`); the order of turning them on and how to go back are in the hub's `docs/SWITCH.md` "Creative rota in the hub".

With `CREATIVE_IN_HUB` = `on` the script:

- **Stops reading** Roster S, Schedule L:M and Training G:H for anything it sends or offers: the Wednesday email's Photo and Video lines, the Friday reminder (a Photo- or Video-only person gets none), Google Calendar invites for Photo and Video (no new invite is made, and an invite it made earlier for a Photo or Video job is left as it is, never updated or removed by the script again), the monthly summary and poster, "my dates", the December thank-you, digests, cover suggestions, the Draft Rota and the Schedule's Photo and Video pick lists (data validation is left as it was; the script no longer rebuilds it). Roster S no longer makes anyone a Creative-shaped email reader. A person whose only reason to get an email was Roster S gets none from the script.
- **Answers `moved`** (`{ok:false, reason:"moved", message:"the Creative rota is kept in the hub"}`, nothing written, no Change Log row) to `setSlot` with `slot` `photo` or `video`, `setTraining` with `job` `photo` or `video`, and `setRosterField` with `field` `creativeRota`. Every other `setRosterField` field, `addRosterPerson` (it no longer adds a Training row because of Roster S; On rota still adds one) and every AV action behave as before.
- **`cantMakeIt`** never reads or clears `photo` / `video`: `expected` lists only the person's AV jobs on that row and may be `""` (a Photo- or Video-only person). With `""` it still adds the person to Away and appends the Swap Log row, and the coordinators' email says only that they cannot make it (no job lines for Photo or Video). The hub frees the Creative job itself after the script says `ok`.
- **Snapshot:** unchanged in shape. `people[].creativeRota`, `services[].slots.photo` / `.video`, `training[].photo` / `.video`, `creativeSlots`, `trainingJobs` and `choices.slots.photo` / `.video` are still sent, read from the frozen columns, so the hub can compare them with its own copy during the overlap. The hub never writes them back.
- **Freezing the columns:** once Nathan says the hub's copy has been right, the script's `freezeCreativeColumns` (run by hand once) protects Roster S, Schedule L:M and Training G:H with a warning-only protection and puts a header note on each: "Kept in the Media hub since <date>. This column is no longer read." It changes no value. The snapshot keeps sending them until a later revision removes them.
- **Going back** (Script property removed or set to anything else): the script reads the columns again exactly as before 1.15. The hub must have copied its values back first (the hub's SWITCH.md says how); the script never copies anything from the hub.

`moved` is a new refusal reason; a hub from before 1.15 treats it as "not saved" like any refusal.

## Links (built by the hub for future emails, not called by the Sheet today)

The hub can mint one-tap links (`/go/<kind>/<token>`) so a future email can say "I'll be there" in one tap. The Apps Script would ask the hub for them; the Sheet never signs them itself. Additive: it changes no snapshot field or action, so `contract` stays `1`.

`POST https://<hub>/api/links`, content type `application/json` only, signed exactly like the hook (`{ts, payload, sig}`, HMAC with the same `SHEET_SECRET`, 5-minute window). `payload` is the JSON string of:

```json
{
	"links": [{ "person": "<rota name>", "service": "<row id>" }],
	"kinds": ["confirm", "cant", "checklist", "sunday"]
}
```

At most 100 entries. Answer (HTTP status carries the failure here, unlike Apps Script actions):

```json
{
	"ok": true,
	"links": [
		{
			"person": "Sam",
			"service": "2026-12-20",
			"urls": { "confirm": "https://<hub>/go/confirm/<token>" }
		}
	]
}
```

- A person with a job on an upcoming row gets every kind asked for. A person only standing by or learning that day gets `sunday` alone. An unknown person or row, a row in the past, or a person with nothing on it gets `urls: {}`.
- Links expire at the end of the day after the service (church time), at most 21 days after they are built. `confirm`, `cant` and `checklist` stop working if the person no longer holds a job on that row.
- Refusals: `401` bad signature or stale `ts`, `415` not `application/json`, `413` too many entries, `400` malformed or unknown kind, `404` links not switched on (the hub has no `LINK_SECRET`). The hub reads D1 only after the signature checks out, and never writes.

## Emails (built by the hub for the short emails, 1.6): dormant

Coordinators edit the words of the short emails in the hub (`/admin/emails/<kind>`: subject, opening, closing; the live parts are fixed). At send time the script asks the hub for the built emails and sends them itself; the hub never sends. Today only the script's `previewSlimWednesday`, `previewSlimFriday` and `previewSlimMonthly` call it, and they send to `TEST_TO` alone. Additive, so `contract` stays `1`.

`POST https://<hub>/api/emails`, content type `application/json` only, signed exactly like the hook and links (`{ts, payload, sig}`, `SHEET_SECRET`, 5-minute window). `payload` is the JSON string of:

```json
{
	"kind": "wednesday",
	"purpose": "preview",
	"people": [{ "person": "<rota name>", "service": "<row id>" }]
}
```

`kind` is `wednesday`, `friday` or `monthly`; `purpose` is `preview` (a test to `TEST_TO`) or `send` (the real thing, once switched on). At most 100 people. Answer:

```json
{
	"ok": true,
	"emails": [
		{ "person": "Sam", "service": "2026-12-20", "subject": "...", "html": "...", "text": "..." },
		{ "person": "Pat", "service": "2026-12-20", "none": "not_on" }
	]
}
```

- Each built email carries the person's one-tap links (as in "Links": all kinds for a job holder, `sunday` alone for someone standing by or learning), the published words (or the starting words when none are published) and, on Wednesday, up to three pinned Team news items meant for that person.
- `none` says why there is no email: `no_row` (unknown row), `past` (the row is in the past), `not_on` (Friday, and the person has no job), `no_email`. The script sends nothing for those.
- The hub writes one counts-only row per call in `email_sends` (kind, purpose, how many people, how many built, the subject line as written, when), after the signature checks out; never who. Coordinators see it on `/admin/emails/history`.
- Refusals: `401` bad signature or stale `ts`, `415` not `application/json`, `413` more than 100 people or too large, `400` malformed, unknown `kind` or `purpose`, `404` not switched on (the hub has no `LINK_SECRET`). On any failure the script falls back to its own builders.

## Form actions (`checkIn`, `trainingUpdate`, `reportProblem`): dormant

Three actions that let the app replace three Google Forms. Each leaves the Sheet exactly as the matching form's answer would, because the script calls that form handler's own code (`ci_apply_`, `tf_handle_`, `pr_handle_`), not a copy of it. The Google Forms keep working beside them.

**Off until switched on.** Every one first checks the Script property `SITE_FORMS`: unless it is exactly `on`, the answer is `{ok:false, reason:"forbidden", message:"off"}`, nothing is read or written, and nothing is emailed. The property does not exist on the live script, so these actions are off until someone sets it. The app must treat `forbidden` with message `off` as "this feature is not switched on yet" and keep showing the Google Form link.

**Emails.** Each form emails the coordinators (see the table). Two switches:

- `"silent": true` in the payload skips every email; the Sheet writes still happen. Default `false` (the form's own emails go).
- Script property `SITE_FORMS_TEST` = `yes` sends any of these emails to the script's `TEST_TO` only, with the TEST MODE banner (the subject starts `[TEST]`), the way `SITE_ENQUIRY_TEST` does for `notifyEnquiry`. `silent` wins over it.

**Who.** `by` is the signed-in person's rota name and must be on the Roster. These are answers about yourself: `name` is optional, and if sent it must equal `by` (otherwise `forbidden`; a coordinator cannot answer for someone else). `checkIn` and `trainingUpdate` also need `by` to be On rota, as the forms' name lists are; `reportProblem` is open to anyone on the Roster, as the problem form is open to the whole team. The same kind as `setMyWishes` without the coordinator option (`site_allowed_` kind `self`).

| action           | fields                                                                                                                                                                                                                                                                                                                                                                                        | writes (the form handler's own)                                                                                                                                               | emails (unless `silent`)                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `checkIn`        | `services` (a `choices.services` value), `often` (`1`, `2`, `3` or `5`), `contact` (a `choices.contact` value); optional `away` (list of `yyyy-MM-dd` dates), `later` (text), `phone` (digits, spaces and `( ) + - .`, up to 40), `note` (text), `silent`, `name`                                                                                                                             | Roster K:M of `by` (and E if `phone`); the date's Away cell on every Schedule row of each `away` date (a whole day, as the form's checkboxes); one Check-in Log row           | one email to the coordinators only if an away date clashes with a job `by` holds, or `note` or `later` is given |
| `trainingUpdate` | `jobs` `{camera, sound, pro, stream}`, all four, each `Trained`, `Training` or `Not trained`; optional `note`, `silent`, `name`                                                                                                                                                                                                                                                               | Training B:E of `by`'s row (the first blank row if they have none); one Training Log row. A full Training tab answers `error` (the log row is still written, as for the form) | one email to the coordinators saying what changed                                                               |
| `reportProblem`  | `service` (`Traditional service`, `Contemporary service` (the Setup names), `Both services`, `A special service` or `Not sure`), `what` (text, 1 to 2000), `stream` (`Yes`, `No`, `Not sure`), and either `id` (a service row id from the last 5 weeks up to 6 days ahead) or `other: true` (the day then goes in `what`); optional `anonymous: true` (leaves the name out), `silent`, `name` | one Problem Log row (day text built from the row `id`, never from a date the app sends)                                                                                       | one email to every coordinator ("a problem was reported")                                                       |

Refusals: `forbidden` (`off`, not on the Roster, not On rota, or `name` is not `by`), `invalid` (a value the form would not offer: a date not in the check-in's list, a `services` value not allowed on Roster K, an `id` outside the recent list, over-long text, a missing required field, a `silent`, `anonymous` or `name` of the wrong type), `locked`, `error` (the Training tab is full, or `by` has no full name on the Roster). Text that could start a formula (`=`, `+`, `-`, `@`) in `note`, `later` and `what` is stored as text. There is no `expected` and no `stale`: like the forms, the newest answer wins. Success is `{ok:true, version}` and the usual `site_notify_("action")`. An unexpected script error still emails the coordinators through the Executions safety net, as for every other write, `silent` or not.

## Worship documents (Sheet to app, 1.5)

`POST https://<hub>/api/worship-docs`, signed like the hook (same body shape, `application/json`), one request per attachment. Payload:

```jsonc
{
	"event": "worshipDoc",
	"messageId": "<Gmail message id>",
	"receivedAt": "<ISO instant the email arrived>",
	"subject": "<subject: used only to find the Sunday, never stored>",
	"fileName": "26-11-22 ... ORDER OF WORSHIP.docx",
	"data": "<base64 of the file>"
}
```

Files: `.pdf`, `.docx`, `.doc`, up to 10 MB each. The app answers `{"ok":true,"id","sunday","service","kind","replaced","parsed","text"}` (`text`: the file's words could be read, added 2026-12-02; older hubs leave it out) (HTTP 200), or `{"ok":false,"reason"}` with 400 (`invalid` plus a `message` naming the field, `unknown_action`, `malformed`) or 401 (`bad_signature`, `expired`). The same `messageId` and `fileName` again replaces the stored file. Never send the email body, the sender's signature or the recipient list.

## Guardian (Roster T, 1.12)

Some young people who want to serve have no email address of their own. A leader's OK in the hub writes their guardian into Roster column T, header `Guardian`, and the script then sends the child's emails to the guardian.

- **The column.** Roster T (column 20), header "Guardian" in row 3, found by header (`guardian_col_`, from T on), so a Sheet without it simply has no guardian feature: the snapshot carries no `guardian` key and `setRosterField guardian` answers `invalid`. The value is a Roster rota name (a team-member guardian; the person's own row is not allowed) or one email address (a guardian not on the team). Blank means none. One-off setup: `setupGuardianColumn` adds the header if the Sheet has none (RUNBOOK "Guardian column").
- **Snapshot.** `people[].guardian` is the cell text (`""` when blank); present on every person when the column exists, absent otherwise.
- **Write.** Only `setRosterField` field `guardian`, coordinators only, with `expected`, one Change Log row ("Roster: <name> guardian"). `SITE_WRITABLE_` grows by Roster T, rows 4 to 33, and nothing else. The typed text is stored as text like every other hub-written cell.
- **Emails.** `recipientFor_(person)` is the one place that decides where a person's email goes: their own Roster H when they have one, else the guardian's address (the guardian row's H for a rota name, else the T email), else nothing, as before. When it is the guardian's address the subject starts "For Sam:" and the email opens with a short box saying it is for Sam. Everything the script sends to one Roster person uses it: the Wednesday team email (the child's own copy goes separately), the Friday reminders and the short emails (`slim_sendEachSet_`), the special-service reminders, the check-in request and reminder, the quarterly away request, "my dates", the December thank-you and the calendar invites (the invite's guest is the guardian's address and its title starts "For Sam:"). The leaders' emails (swap needed, check-in answers, availability clashes, enquiries, the Monday report) go to the leaders and are not affected.
- **On rota with a blank H.** Wherever the script needed an email to count someone, `hasMailTarget_` now counts a Guardian address too. Nothing else about being On rota changed.
- **Sign-in.** `sendSignIn` already sends to any address the hub asks for, so a guardian-only address (a T email) needs no change; the first name in that email is only filled when the address is a Roster H.
- **A linked child added from the hub.** `addRosterPerson` takes an optional `guardian` and then `email` is optional: `{ name, guardian, status }` adds the row with Roster H blank and the guardian written to T. `guardian` is checked exactly as in `setRosterField` (an existing rota name, never the new row's own, or one valid email address; anything else is `invalid`), and the Sheet must have the Guardian column or the answer is `invalid` ("the Roster has no Guardian column yet"). With neither `email` nor `guardian` it is still `invalid` ("email is required"). A given `email` is still refused when another row has it, and an On rota child still gets D "Yes" and a Training row. The Change Log row is the usual "Roster: <rota> added".
- **Never.** A phone or the under-18 record is never read or written here, and the hub never shows `guardian` to volunteers.
- **Sign-in for a child (1.13).** `sendSignIn` takes an optional `child`: a first name of 1 to 30 letters, spaces and `'-.`, starting with a letter; anything else (not text, digits, markup, line breaks, too long) is `invalid` and nothing is sent. With `child`, the email goes to `email` (the guardian's real address) and is worded for a guardian: the subject is "Sam's sign-in code for the Media hub" (or "... sign-in link ..." without a `code`), and it opens "Sam is signing in to the Crestview Media hub. Here is the code; read it to them or type it in yourself." and ends "If Sam isn't signing in, you can ignore this email." The same link and code blocks and the same email look as any sign-in email; the code is never in the subject or a log. The greeting by Roster first name is left out. No `child` means today's email, unchanged.

## Team email (`sendTeamMail`, 1.14): a stopgap, off by default

The hub builds one email and the script sends it, until the hub has its own sender (the hub's `docs/CREATIVE-SPLIT-PLAN.md`, "How the hub would send email", option C). It goes from the script owner's Gmail under that account's daily quota, named **Crestview Media, Creative team**. It writes nothing in the Sheet, appends no Change Log row and sends no "changed" event.

- **Request** (POST, signed like every action): `{"action":"sendTeamMail","by":"app","to":"<one address>","subject":"<one line>","text":"<plain text>","html":"<HTML body>"}`. `to` is ONE address (no comma or semicolon, at most 200 characters); `subject` 1 to 150 characters, no line break (trimmed before sending); `text` 1 to 20,000 characters; `html` 1 to 100,000 characters. Both bodies are required and sent exactly as given (`htmlBody` plus the plain-text `body`); the script adds no reply-to, copy or wrapper, so the hub builds the whole email. Replies go to the sending account.
- **Answers:** `{"ok":true,"version":"..."}`, plus `"test":true` when it went to the test address. Refusals: `forbidden` ("only the app sends team emails" when `by` is not `"app"`; "team email is switched off" while the switch is off), `invalid` (a `message` naming the field), `limited` (hour cap, day cap, or the account near its quota; nothing sent and no place used for the quota case), `locked` (runs under the lock, because the counter is a Script property), `error` (the send failed; it still used a place, so a failure cannot loop). The hub treats any refusal as "not sent" and keeps its own record.
- **Switch:** Script property `SITE_TEAM_MAIL` = `on` (exactly). Absent or anything else = `forbidden`. Off on the live script; turning it on is Nathan's call.
- **Test mode:** Script property `SITE_TEAM_MAIL_TEST` = `yes` sends every one to the script's `TEST_TO` only, subject tagged `[TEST]`, with the yellow TEST MODE banner naming the address it would have gone to.
- **Caps:** at most 20 in any hour and 40 in any 24 hours (rolling; the send times are kept in Script property `SITE_TEAM_MAIL_SENT`, which clears itself; deleting it resets the caps), and never while `MailApp.getRemainingDailyQuota()` is 40 or less, so the rota's own emails always have room.
- **Who may receive it.** Any one valid address the signed request names. The hub holds Creative-only addresses the Roster never sees, and the plan defines the action as "one hub-built email to one address the hub holds"; requiring a Roster or Setup address would refuse exactly the people it is for. This matches `sendSignIn` since 1.10: the signature is the gate, and the caps and the quota headroom stop a leaked secret turning it into a relay.
- **Never** logs the address, subject or body (a failed send logs one fixed line), and never puts the address in an answer.
- It goes again once the hub sends email itself (plan option B); that removal will be its own revision.

## Versioning

Additive fields do not change `contract`. Renaming or removing a field, or changing an action's meaning, bumps it to 2; the app refuses a snapshot whose `contract` it does not know and shows the last good copy.

## Leader alerts and "Gets rota" (1.17)

- **Snapshot.** `people[].getsRota` is true when Roster D is "Yes": who gets the Wednesday team email. An older script omits it; the hub then falls back to "on a rota".
- **`cantMakeIt` takes `silent`** (true or false). True skips only the leaders' email: the job is freed, Away and the Swap Log are written as before. `checkIn`, `trainingUpdate` and `reportProblem` already take it (1.3).
- **`leaderAlert`** (`by` = `"app"`): `subject` (one line, up to 150 characters) and `lines` (1 to 8 texts, up to 2000 each). The script emails the leaders (Setup C10 and its usual alert addresses) with a link to the leaders area. It writes nothing and notifies nobody. At most 30 an hour (`limited`).
- **Who sends.** The hub sends these alerts only while its `MAIL_ALERTS` is on and not in test mode, passing `silent`; if any of its sends fails it calls `leaderAlert`. Otherwise the script emails as before.

## Email choices (1.16)

Before the script emails someone it asks the hub whether they stopped that kind, and for their signed stop link. `POST https://<hub>/api/mail-prefs`, `application/json`, signed like the links: payload `{"setting":"week","people":["<rota name or address>"]}` (at most 100; `setting` is a hub email setting). Answer `{"ok":true,"settings":"<url>","people":[{"person","stopped":false,"stop":"<url>"}]}`. Reads only. A stopped person is not emailed; if the hub cannot be asked, the script sends as before, with no links. Which script email uses which setting: `sunday` for the Friday and special reminders; `week` for the Wednesday email, my dates, thank-yous, the away ask and the check-in reminder; `leaders` for the monthly summary and poster. Sign-in and urgent leader alerts carry no stop link. MailApp cannot set List-Unsubscribe headers.

## AV rota in the hub (1.18)

Script property `AV_IN_HUB` = `on` (exactly). Then:

- `setSlot`, `setNote`, `setStandby`, `setLearning`, `setAway`, `cantMakeIt`, `setMyWishes`, `setTraining`, `setRosterField`, `addRosterPerson`, `setSetupValue`, `addSpecialService`, `applyDraft`, `fillDraft`, `checkIn`, `trainingUpdate` and `reportProblem` answer `moved`; nothing is read or written.
- The Google Form handlers, the hand-edit notice (`siteEditNotify`), `swap_refreshChoices`, `mondayHousekeeping` and `syncCalendar` do nothing, and `installTriggers` installs only the worship import.
- The mail actions are unchanged. The "Try a Sunday" email's join link is the hub's `/try`.
- `setDraftCell` still answers as in 1.9, but since 2026-12-09 the app no longer sends it while its own switch is on: the hub keeps the draft (`av_draft`) and answers it itself. The script's handler is only the way back with the switch off.
- The snapshot is still served, but the hub reads nothing in it it does not keep itself: its own rota, sign-in list and (from the first pull after 2026-12-09) the Draft Rota are laid over it, and checklists are hub documents. Once the hub's draft is imported nothing the Sheet sends is shown anywhere, so the script's triggers can stop and the file can be archived (docs/ROTA-MASTER-PLAN.md A9).

The hub's own switch is the Worker secret `AV_IN_HUB`, set minutes after the property.
