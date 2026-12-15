// The one passkey offer over the real migrations (node:sqlite): at the third sign-in only,
// never on a shared computer or to someone who has a passkey, and counted per account.
import { beforeEach, describe, expect, it } from 'vitest';
import { offerPasskey } from '#lib/passkey-offer.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { noteSignIn, passkeyOfferFor } from './passkey-offer';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await db
		.prepare(
			`INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES ('u-pat', 'Pat', 'pat@example.com', 1, ?, ?)`
		)
		.bind('2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')
		.run();
});

const pat = { userId: 'u-pat', shared: false };

describe('the rule', () => {
	it('offers at the third sign-in only', () => {
		const at = (signIns: number) => offerPasskey({ shared: false, passkeys: 0, signIns });
		expect([1, 2, 3, 4].map(at)).toEqual([false, false, true, false]);
	});
	it('never offers on a shared computer or to someone who has one', () => {
		expect(offerPasskey({ shared: true, passkeys: 0, signIns: 3 })).toBe(false);
		expect(offerPasskey({ shared: false, passkeys: 1, signIns: 3 })).toBe(false);
	});
});

describe('counting sign-ins', () => {
	const signIn = (day: number) => noteSignIn(db, 'u-pat', new Date(Date.UTC(2026, 11, day)));

	it('offers after the third, dated then, and is gone at the fourth', async () => {
		await signIn(1);
		await signIn(2);
		expect(await passkeyOfferFor(db, pat)).toBeNull();
		await signIn(3);
		expect(await passkeyOfferFor(db, pat)).toEqual({ at: '2026-12-03T00:00:00.000Z' });
		expect(await passkeyOfferFor(db, { ...pat, shared: true })).toBeNull();
		await signIn(4);
		await signIn(5);
		expect(await passkeyOfferFor(db, pat)).toBeNull();
		const row = await db.prepare('SELECT value FROM home_marks').first<{ value: string }>();
		expect(Number(row!.value)).toBe(4);
	});

	it('says nothing to someone who already has a passkey', async () => {
		for (const day of [1, 2, 3]) await signIn(day);
		await db
			.prepare(
				`INSERT INTO passkey (id, publicKey, userId, credentialID, counter, deviceType, backedUp)
				 VALUES ('p1', 'k', 'u-pat', 'c', 0, 'singleDevice', 0)`
			)
			.run();
		expect(await passkeyOfferFor(db, pat)).toBeNull();
	});
});
