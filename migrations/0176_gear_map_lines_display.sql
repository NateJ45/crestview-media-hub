-- Booth map lines that read clearly (docs/BOOTH-MAP-PLAN.md "Phase 2"). App-owned, nothing to the Sheet.
-- A line can be drawn as two short jump tags instead of one long run, and can stand for a bundle
-- of channels ("16 ch"). Counts and a word only: nothing private.
ALTER TABLE gear_map_lines ADD COLUMN display TEXT NOT NULL DEFAULT 'line' CHECK (display IN ('line', 'jump'));
ALTER TABLE gear_map_lines ADD COLUMN channels INTEGER NOT NULL DEFAULT 1 CHECK (channels BETWEEN 1 AND 128);
