-- The enquiries board (/admin/enquiries): where each "Try a Sunday" enquiry has got to.
-- stage: new, contacted, tried, joined or closed ("Not going ahead"; kept, never deleted).
-- It runs alongside the older `status` (new, contacted, closed) that the overview's
-- "Answered" button writes: a move on the board keeps both in step (src/lib/server/enquiries.ts).
-- Additive: older rows take the stage their status already said. stage_changed_by is the
-- coordinator's rota name; stage_changed_at an ISO timestamp.
ALTER TABLE enquiries ADD COLUMN stage TEXT NOT NULL DEFAULT 'new';
ALTER TABLE enquiries ADD COLUMN stage_changed_at TEXT;
ALTER TABLE enquiries ADD COLUMN stage_changed_by TEXT;
UPDATE enquiries SET stage = status WHERE status IN ('contacted', 'closed');
