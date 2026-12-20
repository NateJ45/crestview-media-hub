import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ invalidateAll: async () => {} }));
const { reloadPage } = await import('./reload.js');
const { RELOAD_LIMIT_MS } = await import('./time-limit.js');

afterEach(() => void vi.useRealTimers());

describe('reloadPage', () => {
	it('says whether the new data landed, and lets a real failure through', async () => {
		expect(await reloadPage()).toBe(true);
		await expect(reloadPage(() => Promise.reject(new Error('no')))).rejects.toThrow('no');
	});
	it('carries on when the reload is too slow', async () => {
		vi.useFakeTimers();
		const got = reloadPage(() => new Promise(() => {}));
		await vi.advanceTimersByTimeAsync(RELOAD_LIMIT_MS);
		expect(await got).toBe(false);
	});
});

// A bare `await invalidateAll()` can hold a busy button for as long as the network likes. The
// service page and the schedule are still to move over (docs/DESIGN.md "Waiting").
const LATER = [/components\/service\//, /components\/schedule\//, /\(team\)\/my\/schedule\//];

describe('nothing waits on a bare reload', () => {
	const files = (dir: string): string[] =>
		readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
			const path = join(dir, e.name).replaceAll('\\', '/');
			if (e.isDirectory()) return files(path);
			return /\.(svelte|ts)$/.test(e.name) && !/\.spec\.ts$/.test(e.name) ? [path] : [];
		});
	it('uses reloadPage', () => {
		const bare = files('src').filter(
			(f) =>
				!LATER.some((r) => r.test(f)) &&
				f !== 'src/lib/reload.ts' &&
				/await invalidateAll\(\)/.test(readFileSync(f, 'utf8').replace(/^\s*(\/\/|\*).*$/gm, ''))
		);
		expect(bare).toEqual([]);
	});
});
