<script lang="ts">
	// Today's reading on home (DESIGN.md "Faith on home"): three short pieces from public-domain
	// texts, picked by the date, the same for everyone: the crew prayer, the day's Spurgeon and the
	// week's catechism question. The card holds no Scripture words (those are the NIV from API.Bible
	// and live on the reading pages, with Biblica's notice). No streak, no count, no "you missed",
	// nothing red; reading is for today and the page is always the same page tomorrow.
	import { Card } from '#lib/components/ui/index.js';
	import { SEASON_LOOK, SEASON_NAME, type Season } from '#lib/church-year.js';
	import { opening } from '#lib/faith/view.js';
	import { sceneKey } from '#lib/faith/pray-now.js';
	import { officeAt } from '#lib/faith/select.js';
	import SeasonChip from '#lib/components/faith/SeasonChip.svelte';
	import type { ModuleView } from '#lib/home/types.js';

	let {
		view,
		prayNow = false
	}: {
		view: Extract<ModuleView, { kind: 'faith' }>;
		/** The Pray now module is on the page: it carries the office, so this card leaves it out. */
		prayNow?: boolean;
	} = $props();
	const f = $derived(view.faith);
	const season = $derived(SEASON_LOOK[f.year.season as Season]);
	// The edge is the identity colour of the office the clock is in, as on the module and reader.
	const scene = $derived(sceneKey(officeAt(view.hour), season));
	// Morning's reading until the afternoon, Evening's from four o'clock (the church clock).
	const spurgeon = $derived(
		view.hour >= 16
			? (f.devotional.evening ?? f.devotional.morning)
			: (f.devotional.morning ?? f.devotional.evening)
	);
	const slot = $derived(
		spurgeon && spurgeon === f.devotional.evening && view.hour >= 16 ? 'Evening' : 'Morning'
	);
</script>

<Card
	sem="faith"
	title="Today’s reading"
	link={{ href: '/my/faith', label: 'Open' }}
	pad="md"
	tour="home-faith"
>
	<div class="faith" data-season={season} data-scene={scene}>
		<p class="day">
			<SeasonChip season={f.year.season as Season} />
			{#if f.year.label !== SEASON_NAME[f.year.season as Season]}<span>{f.year.label}</span>{/if}
		</p>
		{#if f.sunday}
			<section aria-label="This Sunday’s readings">
				<h3 class="sub">Sunday’s readings</h3>
				<p class="read">
					<a href="/my/faith#sunday">{f.sunday.passages.map((p) => p.ref).join(', ')}</a>
				</p>
			</section>
		{/if}
		{#if f.prayer}
			<section aria-label="Crew prayer">
				<h3 class="sub">
					{f.prayer.from === 'collect' ? 'Prayer for the week' : 'Prayer for the crew'}
				</h3>
				<p class="read">{opening(f.prayer.text, 260)}</p>
				<p class="src">
					{f.prayer.from === 'collect' ? f.prayer.title : `${f.prayer.title}, Matthew Henry`}
				</p>
			</section>
		{/if}
		{#if spurgeon}
			<section aria-label="Spurgeon, {slot}">
				<h3 class="sub">{slot} with Spurgeon</h3>
				<p class="read">{opening(spurgeon.text, 240)}</p>
				{#if spurgeon.ref}<p class="src">{spurgeon.ref}</p>{/if}
			</section>
		{/if}
		{#if f.catechism}
			<section aria-label="Shorter Catechism">
				<h3 class="sub">Shorter Catechism, question {f.catechism.n}</h3>
				<p class="q">{f.catechism.q}</p>
				<p class="read">{f.catechism.a}</p>
			</section>
		{/if}
		<p class="foot">
			<a href="/my/faith">All of today’s reading</a>
			{#if f.office && !prayNow}
				<a href="/my/office?office={f.office.id}">Pray {f.office.name}</a>
			{/if}
		</p>
	</div>
</Card>

<style>
	.faith {
		border-inline-start: 3px solid var(--office-bg); /* raw-ok: a hairline rule, no width token */
		padding-inline-start: var(--s-4);
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.day {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	section {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.sub {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.read,
	.q,
	.src {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.read {
		color: var(--ink);
		font-size: var(--t-base);
		line-height: var(--lh-body);
		text-wrap: pretty;
	}
	.q {
		color: var(--ink);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	.read a {
		color: var(--ink);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.src {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-5);
		margin: 0;
		font-size: var(--t-sm);
	}
	.foot a {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		color: var(--ink);
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	@media (pointer: coarse) {
		.foot a {
			min-height: 44px;
		}
	}
</style>
