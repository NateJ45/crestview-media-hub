-- Celebrations opt-out (UI unity wave 2.4, docs/DESIGN.md "Game layer", "Moments"). A person may
-- turn the moments (the level and badge cards) off and back on. This is their own choice, off by
-- default (0 = moments show). It silences the card only: XP, levels, badges and the For you rows
-- are untouched, and nothing is removed. Unlike `level` and `badges`, which only go up, this one
-- column may go both ways.
ALTER TABLE xp_seen ADD COLUMN quiet INTEGER NOT NULL DEFAULT 0;
