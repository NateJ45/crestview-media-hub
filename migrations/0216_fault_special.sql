-- A fault on a special service carries its name (flow audit round 2): `service` stays one of
-- '', 'Traditional' or 'Contemporary', and `special` holds "Late carol service".
ALTER TABLE faults ADD COLUMN special TEXT NOT NULL DEFAULT '';
