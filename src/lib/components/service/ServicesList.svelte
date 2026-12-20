<script lang="ts">
	// The list of services (DESIGN.md "The services list"): a month with a dot on every service day at
	// the left, and the services in folding groups by kind: Sundays, each repeating service, and the
	// special ones. A row says the day, the services and times, your own jobs, and what is still open,
	// and goes to that day's page. Below 1024px the month is behind one button. No other person's name
	// is here: Many weeks and By person hold those. People who may read shoots get one quiet
	// "Shoots" button under the month, to the team's Shoots page.
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, EmptyState } from '#lib/components/ui/index.js';
	import { serviceName } from '#lib/catalog.js';
	import { plural } from '#lib/format.js';
	import type { RotaDay } from '#lib/full-rota.js';
	import type { ManyWeeksData } from '#lib/server/many-weeks.js';
	import { servicePath } from '#lib/service-page.js';
	import { dayDateIn } from '#lib/team.js';
	import MonthDots from './MonthDots.svelte';
	import ServiceLayout from './ServiceLayout.svelte';

	let { data, past }: { data: ManyWeeksData; past: boolean } = $props();

	const FIRST = 8;
	interface Group {
		id: string;
		title: string;
		rows: RotaDay[];
	}
	const rows = $derived(data.months.flatMap((m) => m.days));
	const groups = $derived.by((): Group[] => {
		const repeats = (data.groups ?? []).map((g) => ({
			id: g.id,
			title: g.name,
			rows: rows.filter((r) => g.rows.includes(r.id))
		}));
		const taken = new Set(repeats.flatMap((g) => g.rows.map((r) => r.id)));
		return [
			{ id: 'sundays', title: 'Sundays', rows: rows.filter((r) => !r.special) },
			...repeats,
			{
				id: 'special',
				title: 'Special services',
				rows: rows.filter((r) => r.special && !taken.has(r.id))
			}
		].filter((g) => g.rows.length);
	});

	let folded = $state<Record<string, boolean>>({});
	let all = $state<Record<string, boolean>>({});

	const what = (d: RotaDay) =>
		d.special ? [d.note || 'Special service'] : (data.lines?.[d.id] ?? []);
	const mine = (d: RotaDay) => {
		const list = d.jobs
			.filter((j) => j.mine)
			.map((j) =>
				j.service && !d.special ? `${j.job}, ${serviceName(j.service, d.date)}` : j.job
			);
		return [...new Set(list)].join('; ');
	};
	// The AV jobs only: Creative and the band are counted on the service page itself.
	const fillWords = (d: RotaDay) =>
		past || !d.jobs.length ? '' : d.open ? `${plural(d.open, 'AV place')} open` : 'AV filled';

	async function goTo(id: string) {
		folded[id] = false;
		await tick();
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const el = document.getElementById(`g-${id}`);
		el?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
		el?.querySelector('button')?.focus({ preventScroll: true });
	}
	async function showAll(id: string) {
		all[id] = true;
		await tick();
		const links = document.getElementById(`g-${id}`)?.querySelectorAll('a');
		links?.[FIRST]?.focus({ preventScroll: true });
	}
	const hrefFor = (date: string) => servicePath(date);
</script>

{#snippet left()}
	<div class="side">
		<MonthDots today={data.today ?? ''} days={data.days ?? []} {hrefFor} />
		{#if groups.length > 1}
			<ul class="jump" aria-label="Kinds of service">
				{#each groups as g (g.id)}
					<li>
						<button type="button" onclick={() => goTo(g.id)}>
							<span>{g.title}</span><span class="n">{g.rows.length}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if can(page.data.myRoles, 'shoots.read')}
			<span class="shoots">
				<Button variant="quiet" size="sm" icon="camera" href="/my/shoots">Shoots</Button>
			</span>
		{/if}
	</div>
{/snippet}

{#snippet middle()}
	{#each groups as g (g.id)}
		<section id="g-{g.id}" aria-labelledby="g-{g.id}-h">
			<h2 id="g-{g.id}-h">
				<button
					type="button"
					aria-expanded={!folded[g.id]}
					aria-controls="g-{g.id}-b"
					onclick={() => (folded[g.id] = !folded[g.id])}
				>
					<span class="chev" class:down={!folded[g.id]}><Icon name="chevron" size={16} /></span>
					{g.title}
					<span class="n">{g.rows.length}</span>
				</button>
			</h2>
			<div id="g-{g.id}-b" hidden={folded[g.id]}>
				<ul class="rows">
					{#each all[g.id] ? g.rows : g.rows.slice(0, FIRST) as d (d.id)}
						{@const you = mine(d)}
						<li>
							<a href={hrefFor(d.date)}>
								<span class="date">{dayDateIn(d.date, data.today ?? '')}</span>
								<span class="what">
									{#each what(d) as w (w)}<span>{w}</span>{/each}
									{#if d.changed}<span class="soft">Changed for this date</span>{/if}
								</span>
								<span class="you">
									{#if you}You: {you}{/if}
								</span>
								<span class="state" class:open={!past && d.open > 0}>{fillWords(d)}</span>
								<span class="go"><Icon name="chevron" size={16} /></span>
							</a>
						</li>
					{/each}
				</ul>
				{#if !all[g.id] && g.rows.length > FIRST}
					<Button variant="quiet" size="sm" onclick={() => showAll(g.id)}>
						Show all {g.rows.length}
					</Button>
				{/if}
			</div>
		</section>
	{:else}
		<EmptyState title={past ? 'No earlier services' : 'No services coming up'} icon="calendar">
			{past
				? 'The Schedule starts with the Sundays it was given when the hub took it over.'
				: 'The hub adds the Sundays every Monday. Check back then.'}
		</EmptyState>
	{/each}
{/snippet}

<ServiceLayout view="middle" {left} {middle} />

<style>
	.side {
		display: grid;
		gap: var(--s-4);
	}
	/* A quiet button's words line up with the text over it. */
	.shoots {
		justify-self: start;
		margin-inline-start: calc(-1 * var(--s-4));
	}
	ul,
	h2 {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	section {
		min-width: 0;
		scroll-margin-top: calc(var(--rail-h) + var(--s-4));
		container-type: inline-size;
	}
	h2 {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	h2 button,
	.jump button {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--row-table);
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.jump {
		border-top: 1px solid var(--ln);
		padding-top: var(--s-2);
	}
	.jump button {
		justify-content: space-between;
		padding-inline: var(--s-2);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
	}
	.jump button:hover {
		background: var(--sf2);
	}
	.n {
		color: var(--ink2);
		font-weight: var(--w-regular);
		font-variant-numeric: tabular-nums;
	}
	.chev {
		display: inline-grid;
		color: var(--ink3);
		transition: transform var(--dur-move);
	}
	.chev.down {
		transform: rotate(90deg);
	}
	.rows {
		border-top: 1px solid var(--ln);
	}
	.rows li {
		border-bottom: 1px solid var(--ln);
	}
	a {
		display: grid;
		grid-template-columns: 9rem minmax(0, 3fr) minmax(0, 2fr) 7rem auto;
		align-items: center;
		gap: var(--s-1) var(--s-4);
		min-height: var(--row-table);
		padding: var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		text-decoration: none;
	}
	a:hover {
		background: var(--sf2);
	}
	a:focus-visible,
	button:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--ring-w-2) * -1);
		border-radius: var(--r-sm);
	}
	.date {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.what {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-4);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.soft,
	.state {
		color: var(--ink2);
	}
	.you {
		min-width: 0;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.state {
		text-align: end;
	}
	.state.open {
		color: var(--ink);
	}
	.go {
		display: inline-grid;
		color: var(--ink3);
	}
	@container (max-width: 40rem) {
		a {
			grid-template-columns: minmax(0, 1fr) auto auto;
			column-gap: var(--s-2);
		}
		.what,
		.you {
			grid-column: 1 / -1;
		}
		.you:empty {
			display: none;
		}
		.state {
			grid-area: 1 / 2;
		}
		.go {
			grid-area: 1 / 3;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
