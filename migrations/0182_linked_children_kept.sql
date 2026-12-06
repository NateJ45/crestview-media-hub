-- Linked children: a leader's "keep the link" after the child turns 18 (docs/GUARDIANS-PLAN.md).
-- The Needs you row asks whether the young adult now has their own email; this mark only quiets
-- the row. Nothing here ends a link.
ALTER TABLE guardian_links ADD COLUMN kept_by TEXT;
ALTER TABLE guardian_links ADD COLUMN kept_at TEXT;
