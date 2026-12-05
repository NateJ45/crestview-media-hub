-- Shoot pipeline (docs/CREATIVE-TOOLS-PLAN.md part 2, docs/REFERENCE.md "Shoot board"): a library item may
-- say which shoot it came from. Optional: older pictures stay unlinked, and the pipeline then
-- falls back to the claims' "uploaded" marks. App-owned like the rest of `media`.
ALTER TABLE media ADD COLUMN shoot_id TEXT REFERENCES shoots (id);
CREATE INDEX media_shoot ON media (shoot_id) WHERE shoot_id IS NOT NULL;
CREATE INDEX social_posts_shoot ON social_posts (shoot_id) WHERE shoot_id IS NOT NULL;
