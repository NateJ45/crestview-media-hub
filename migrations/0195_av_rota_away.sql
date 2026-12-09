-- The AV rota in the hub, step A2 (docs/ROTA-MASTER-PLAN.md section 3a, docs/REFERENCE.md "AV rota
-- in the hub", 2026-12-08). Schedule H (who is away that Sunday) joins the copy, so `setAway` and
-- "I can't make it" have somewhere to land once AV_IN_HUB is on: the rota names, sorted, joined by
-- ", " ('' for nobody). The pull fills it from the Sheet like every other field. History rows may
-- now name the 'away' field and the 'hub' source writes of src/lib/server/av-rota.ts.
ALTER TABLE av_sundays ADD COLUMN away TEXT NOT NULL DEFAULT '';
