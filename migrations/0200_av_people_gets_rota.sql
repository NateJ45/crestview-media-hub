-- Roster D "Gets rota" (who gets the Wednesday email) kept in the hub, so leaders can change it
-- now the Sheet is retired. 'Yes', 'No' or '' (never answered: the email goes to them while they
-- are on a rota). Filled from the mirror, which still holds the Sheet's last answer.
ALTER TABLE av_people ADD COLUMN gets_rota TEXT NOT NULL DEFAULT '';
UPDATE av_people SET gets_rota = COALESCE(
	(SELECT CASE p.gets_rota WHEN 1 THEN 'Yes' WHEN 0 THEN 'No' ELSE '' END
	 FROM people p WHERE p.rota = av_people.rota),
	''
);
