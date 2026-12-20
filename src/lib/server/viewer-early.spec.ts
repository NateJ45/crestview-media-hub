// The access reads start beside the session check for a sign-in this Worker has seen before
// (viewer.ts `expectViewer`). These hold that it is only a head start: what is true now decides,
// on the very next request, in every Worker. Placeholder names (the fixture rota) only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Auth } from './auth';
import { memoryD1 } from './d1-sqlite.testutil';
import { grantRole, revokeGrant } from './role-grants';
import { seedRota } from './rota-seed.testutil';
import { instrumentD1, withTiming } from './timing';
import { expectViewer, resolveViewer } from './viewer';

/** A class, as the real binding has: the wrapper in timing.ts sits on its prototype. */
class Statement {
	constructor(
		readonly inner: D1PreparedStatement,
		private on: Binding
	) {}
	bind(...a: unknown[]) {
		return new Statement(this.inner.bind(...a), this.on);
	}
	all() {
		return this.on.later(() => this.inner.all());
	}
	first() {
		return this.on.later(() => this.inner.first());
	}
	run() {
		return this.on.later(() => this.inner.run());
	}
}

/** Counts how many reads had to wait for an earlier one: each round answers together. */
class Binding {
	waits = 0;
	private round: Promise<void> | null = null;
	constructor(private inner: ReturnType<typeof memoryD1>) {}
	later<T>(run: () => Promise<T>): Promise<T> {
		this.round ??= new Promise((r) =>
			setTimeout(() => {
				this.waits++;
				this.round = null;
				r();
			}, 5)
		);
		return this.round.then(run);
	}
	prepare(sql: string) {
		return new Statement(this.inner.prepare(sql) as unknown as D1PreparedStatement, this);
	}
	batch(list: { inner: D1PreparedStatement }[]) {
		return this.later(() =>
			(this.inner as unknown as D1Database).batch(list.map((s) => s.inner ?? s) as never)
		);
	}
}

let db: D1Database;
let email: string;
let signedIn: boolean;
const auth = {
	api: {
		getSession: async () =>
			signedIn ? { user: { id: 'u1', email }, session: { id: 's1', createdAt: new Date() } } : null
	}
} as unknown as Auth;
const headers = (token = 'one') => new Headers({ cookie: `better-auth.session_token=${token}` });

/** One request, as hooks.server.ts makes it. */
const ask = (token?: string) =>
	withTiming(async () => {
		const from = (db as unknown as Binding).waits;
		expectViewer(db, headers(token));
		const viewer = await resolveViewer(auth, db, headers(token), '');
		return { viewer, waits: (db as unknown as Binding).waits - from };
	});

beforeEach(async () => {
	signedIn = true;
	db = new Binding(memoryD1()) as unknown as D1Database;
	instrumentD1(db);
	await seedRota(db);
	email = 'pat@example.com';
});

describe('the head start on who is signed in', () => {
	it('saves a wait the second time and answers the same', async () => {
		const first = await ask();
		const again = await ask();
		expect(first.viewer?.rota).toBe('Pat');
		expect(again.viewer).toEqual(first.viewer);
		expect(again.waits).toBeLessThan(first.waits);
	});

	it('a role given, then taken away, counts at the next request', async () => {
		await ask();
		const given = await withTiming(() =>
			grantRole(db, { subject: 'Pat', kind: 'rota', role: 'creativeLead' }, 'Jordan')
		);
		expect((await ask()).viewer?.roles).toContain('creative:lead');
		await withTiming(() =>
			revokeGrant(db, (given as { grant: { id: number } }).grant.id, 'Jordan')
		);
		expect((await ask()).viewer?.roles).not.toContain('creative:lead');
	});

	it('someone paused on the Roster is out at the next request', async () => {
		expect((await ask()).viewer).not.toBeNull();
		await db.prepare(`UPDATE av_people SET status = 'Paused' WHERE rota = 'Pat'`).run();
		const after = (await ask()).viewer;
		expect(after?.onRota ?? false).toBe(false);
	});

	it('a signed-out session is nobody, whatever was remembered', async () => {
		await ask();
		signedIn = false;
		expect((await ask()).viewer).toBeNull();
	});

	it('a sign-in that turns out to be someone else gets that person only', async () => {
		await ask();
		email = 'sam@example.com';
		expect((await ask()).viewer?.rota).toBe('Sam');
	});
});
