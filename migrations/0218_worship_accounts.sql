-- Accounts ahead of the first sign-in for the Worship team off the Roster (src/lib/server/
-- worship-accounts.ts, docs/REFERENCE.md "Worship band rota"). New team rows get one when they are
-- added; this fills in the people added before that, so a leader can give them a band seat or a
-- choir place now. The row is the one Better Auth makes at a first sign-in (32-character id, the
-- name from the team row, emailVerified 0); signing in later finds it by address. Sends nothing.
INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt)
SELECT lower(hex(randomblob(16))), COALESCE(MAX(x.name), x.subject), x.subject, 0, NULL,
	strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM (
	SELECT lower(trim(subject)) AS subject, name FROM team_members
	WHERE kind = 'email' AND team = 'worship' AND revoked_at IS NULL
	UNION ALL
	SELECT lower(trim(subject)), name FROM role_grants
	WHERE kind = 'email' AND role IN ('worship', 'worshipLead') AND revoked_at IS NULL
) x
WHERE x.subject LIKE '%@%' AND NOT EXISTS (SELECT 1 FROM "user" u WHERE lower(u.email) = x.subject)
GROUP BY x.subject;
