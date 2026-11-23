-- Photo and Video on the Schedule and the Training tab (docs/sheet-contract.md, contract 1.7).
-- Both are OPTIONAL columns in the Sheet, so these columns are nullable with no default:
-- NULL = the Sheet has no such column (older Sheet or snapshot), '' = the column exists and
-- nobody is on it. The rota sync still replaces these tables on every pull.
ALTER TABLE services ADD COLUMN photo TEXT;
ALTER TABLE services ADD COLUMN video TEXT;
ALTER TABLE draft ADD COLUMN photo TEXT;
ALTER TABLE draft ADD COLUMN video TEXT;
ALTER TABLE training ADD COLUMN photo TEXT;
ALTER TABLE training ADD COLUMN video TEXT;
