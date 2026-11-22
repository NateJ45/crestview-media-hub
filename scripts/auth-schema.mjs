// Prints the SQL for Better Auth's tables (user, session, account, verification,
// passkey, rateLimit) as configured in src/lib/server/auth.ts. Used to write
// migrations/0002_auth.sql (plus 0010_signin_code.sql: session.shared); rerun after a Better Auth upgrade or plugin change and
// diff against the migration. Usage: node scripts/auth-schema.mjs
import { DatabaseSync } from 'node:sqlite';
import { getMigrations } from 'better-auth/db/migration';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { magicLink } from 'better-auth/plugins/magic-link';
import { passkey } from '@better-auth/passkey';

const { compileMigrations } = await getMigrations({
	database: new DatabaseSync(':memory:'),
	rateLimit: { storage: 'database' },
	session: { additionalFields: { shared: { type: 'boolean', required: false, input: false } } },
	plugins: [magicLink({ sendMagicLink() {} }), emailOTP({ sendVerificationOTP() {} }), passkey()]
});
console.log(await compileMigrations());
