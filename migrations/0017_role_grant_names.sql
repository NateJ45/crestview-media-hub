-- People off the rota (the pastors, other church staff) can be given a role by email on
-- /admin/people/roles. They have no Roster row, so the name the admin types is kept here.
-- NULL for grants made to someone on the Roster (their Roster name is used instead).
-- No existing data changes: the column is new and empty.
ALTER TABLE role_grants ADD COLUMN name TEXT;
