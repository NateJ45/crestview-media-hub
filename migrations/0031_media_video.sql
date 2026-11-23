-- Short MP4 videos in the media library (src/lib/server/media.ts, media-video.ts). A video row
-- has mime 'video/mp4', its file at media/<id>/video.mp4, `width`/`height` from the video track
-- and `duration` in seconds (both read from the file on the server). `poster` is the picture
-- shown before it plays: the id of a library picture, or 'own' for a JPEG stored with the video
-- at media/<id>/poster.jpg. Same release gate as pictures. Pictures leave both columns null.
ALTER TABLE media ADD COLUMN duration REAL;
ALTER TABLE media ADD COLUMN poster TEXT;
