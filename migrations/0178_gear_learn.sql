-- Learn the kit (docs/BOOTH-MAP-PLAN.md "Phase 5a"). App-owned: the rota sync never touches this.
-- `links` is a JSON list of up to 8 {label, kind, url} (https only, checked by cleanGearLinks),
-- `model` is make and model words, and `panel` is the slug of a panel trainer ('' = none).
-- There are on purpose NO columns for serial numbers, addresses, passwords or prices.
ALTER TABLE gear ADD COLUMN links TEXT NOT NULL DEFAULT '[]';
ALTER TABLE gear ADD COLUMN model TEXT NOT NULL DEFAULT '';
ALTER TABLE gear ADD COLUMN panel TEXT NOT NULL DEFAULT '';
