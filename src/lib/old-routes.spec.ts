// The old Sunday, rota and worship routes answer with one hop (docs/SERVICE-PAGE-PLAN.md section 2):
// a GET is a permanent redirect with its query kept, a form posted by a page left open is a 303,
// and none of them lands on another old address.
import { describe, expect, it } from 'vitest';
import * as rota from '../routes/(team)/my/rota/+server';
import * as rotaMonth from '../routes/(team)/my/rota/month/+server';
import * as thisSunday from '../routes/(team)/my/this-sunday/+server';
import * as sundayOrder from '../routes/(team)/my/this-sunday/order/+server';
import * as sundayBrief from '../routes/(team)/my/this-sunday/brief/+server';
import * as worshipOrder from '../routes/worship-team/order/+server';
import * as practice from '../routes/worship-team/band/practice/+server';
import * as bandRota from '../routes/worship-team/band/rota/+server';
import * as crew from '../routes/worship-team/band/crew/+server';
import * as publicOrder from '../routes/(public)/worship/order/+server';

type Handler = (e: never) => unknown;
const hop = async (fn: Handler, path: string) => {
	try {
		await fn({ url: new URL(`https://hub.example${path}`) } as never);
	} catch (e) {
		return e as { status: number; location: string };
	}
	throw new Error('did not redirect');
};

const OLD =
	/\/(my\/rota|my\/this-sunday|worship-team\/order|worship-team\/band\/(practice|rota|crew))/;

describe('the old routes', () => {
	const gets: [string, Handler, string, string][] = [
		['/my/rota', rota.GET, '/my/rota?when=past', '/my/schedule?when=past'],
		[
			'/my/rota/month',
			rotaMonth.GET,
			'/my/rota/month?month=2026-12',
			'/my/schedule/month?month=2026-12'
		],
		[
			'/my/this-sunday',
			thisSunday.GET,
			'/my/this-sunday?date=2026-12-20',
			'/my/schedule/2026-12-20'
		],
		[
			'/my/this-sunday/order',
			sundayOrder.GET,
			'/my/this-sunday/order',
			'/my/schedule/next?tab=order'
		],
		[
			'/my/this-sunday/brief',
			sundayBrief.GET,
			'/my/this-sunday/brief',
			'/my/schedule/next?tab=files'
		],
		['/worship-team/order', worshipOrder.GET, '/worship-team/order', '/my/schedule/next?tab=order'],
		[
			'/worship-team/band/practice',
			practice.GET,
			'/worship-team/band/practice?date=2026-12-20',
			'/my/schedule/2026-12-20?tab=order'
		],
		[
			'/worship-team/band/rota',
			bandRota.GET,
			'/worship-team/band/rota',
			'/my/schedule?team=worship'
		],
		['/worship-team/band/crew', crew.GET, '/worship-team/band/crew', '/my/schedule/next'],
		['/worship/order', publicOrder.GET, '/worship/order?a=1', '/my/schedule/next?a=1&tab=order']
	];
	it.each(gets)('%s is one permanent hop to the new address', async (_n, fn, from, to) => {
		const r = await hop(fn, from);
		expect(r.status).toBe(308);
		expect(r.location).toBe(to);
		expect(r.location).not.toMatch(OLD);
	});

	it('answers a posted form with a 303 to the new page', async () => {
		expect((await hop(rota.POST, '/my/rota?/slot')).status).toBe(303);
		expect((await hop(rota.POST, '/my/rota?/slot')).location).toBe('/my/schedule');
		expect((await hop(worshipOrder.POST, '/worship-team/order')).location).toBe(
			'/my/schedule/next?tab=order'
		);
	});
});
