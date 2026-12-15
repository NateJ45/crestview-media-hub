-- Leaders may now pick the six first jobs' colour and icon (docs/REFERENCE.md "Jobs"). Screens drew
-- those jobs' icons from code until now, and two stored icons never matched what people saw:
-- Camera wore the video icon and Photo the camera. Store what people see, so nothing changes on
-- screen and a leader's pick starts from it. Only a row still holding its seeded icon is changed.
UPDATE jobs SET icon = 'video' WHERE key = 'camera' AND icon = 'camera';
UPDATE jobs SET icon = 'camera' WHERE key = 'photo' AND icon = 'image';
-- jobs is a shared table (SHARED_TABLES): a running Worker must drop its kept copy.
INSERT INTO data_version (name, v) VALUES ('jobs', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1;
