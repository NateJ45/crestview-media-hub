// The waiting "Needs you" card has its rows in the server's own HTML, so a slow phone never shows a
// bare bar while the scripts load.
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { HOME_NEEDS } from '#lib/home/home-needs.js';
import Skeleton from '#lib/components/ui/Skeleton.svelte';
import HomeNeeds from './HomeNeeds.svelte';

describe('HomeNeeds while its rows are on the way', () => {
	it('draws a row for each place in the list', () => {
		const { body } = render(HomeNeeds, {
			props: { needs: { all: '/my/needs', list: new Promise<never>(() => {}) } }
		});
		expect(body.match(/class="wrow/g)).toHaveLength(HOME_NEEDS);
		expect(body).toContain('Getting what needs you');
	});

	it('any other skeleton still waits before it shows', () => {
		expect(render(Skeleton, { props: {} }).body).not.toContain('role="status"');
		expect(render(Skeleton, { props: { delay: 0, loading: false } }).body).not.toContain(
			'role="status"'
		);
	});
});
