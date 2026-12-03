-- Roster column S "Creative rota" (contract 1.10): Yes = can be put on Photo or Video, even when
-- Not on the AV rota. The sync replaces `people` on every pull; an older script sends none (0).
ALTER TABLE people ADD COLUMN creative_rota INTEGER NOT NULL DEFAULT 0;
