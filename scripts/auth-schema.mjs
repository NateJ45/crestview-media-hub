// Prints the SQL for Better Auth's tables (user, session, account, verification,
// passkey, rateLimit) as configured in src/lib/server/auth.ts. Used to write
// migrations/0002_auth.sql; rerun after a Better Auth upgrade or plugin change and
// diff against the migration. Usage: node scripts/auth-schema.mjs
import { DatabaseSync } from 'node:sqlite';
import { getMigrations } from 'better-auth/db/migration';
import { magicLink } from 'better-auth/plugins/magic-link';
import { passkey } from '@better-auth/passkey';

const { compileMigrations } = await getMigrations({
	database: new DatabaseSync(':memory:'),
	rateLimit: { storage: 'database' },
	plugins: [magicLink({ sendMagicLink() {} }), passkey()]
});
console.log(await compileMigrations());
