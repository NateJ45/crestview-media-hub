-- A "Try a Sunday" enquiry may name the Sunday the visitor would like to shadow (picked from the
-- public "Sundays you could shadow" strip). yyyy-mm-dd, always a Sunday; NULL = any Sunday.
-- Additive: older rows have none.
ALTER TABLE enquiries ADD COLUMN sunday TEXT;
