-- Small picture sizes, 2026-12-11 (docs/REFERENCE.md "Media library", docs/PERFORMANCE.md "Pictures").
-- `small` lists the WebP widths (480, 800) stored beside a picture's JPEG `sizes` at
-- media/<id>/<width>.webp, made in the browser at upload or by scripts/media-small.mjs for
-- pictures added before. Only ever narrower than the first JPEG. Empty for videos and for
-- pictures that are already that small.
ALTER TABLE media ADD COLUMN small TEXT NOT NULL DEFAULT '[]';
