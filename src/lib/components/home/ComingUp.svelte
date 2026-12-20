<script lang="ts">
	// "Confirmed": the dates the person is on, one row per date (docs/CALMER-HUB-TAKE.md). Each row
	// opens that date's page. A job handed back sits in its own short list under it ("You said you
	// can't"), with a quiet "I can make it" while it is still open (the existing `backAfterAll`, asked
	// first). Nothing waiting for an answer is here: it has its own cards above.
	import { postSaid } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { ConfirmSheet } from '#lib/components/ui/index.js';
	import { musicAt, shootsAt, type ComingRow, type HomeShoot } from '#lib/home/my-home.js';
	import { dateTile, dayDate } from '#lib/team.js';
	import HomeSection from './HomeSection.svelte';

	let {
		rows,
		awayLink = false,
		music = {},
		shoots = new Map(),
		onemail
	}: {
		rows: ComingRow[];
		/** The month below takes days away: a phone gets a link down to it. */
		awayLink?: boolean;
		/** How many charts, recordings and links are on a date this person sings or plays. */
		music?: Record<string, number>;
		/** The shoots this person has a spot on, by date. */
		shoots?: ReadonlyMap<string, HomeShoot[]>;
		/** Opens "Email my leader". */
		onemail?: (date: string) => void;
	} = $props();

	// A phone shows six, then "Show all"; from 1280px there is room for twelve before it (the rows
	// past the sixth are only hidden by CSS below that width, so the list fills the screen it has).
	const SHOWN = 6;
	const SHOWN_WIDE = 12;
	let all = $state(false);
	const on = $derived(rows.filter((r) => r.state !== 'handed'));
	const handed = $derived(rows.filter((r) => r.state === 'handed'));
	const shown = $derived(all ? on : on.slice(0, SHOWN_WIDE));

	// "I can make it after all" writes the rota, so it asks first, then says what happened.
	let backFor = $state<ComingRow | null>(null);
	let backOpen = $state(false);
	let backBusy = $state(false);
	$effect(() => {
		if (!backOpen && !backBusy) backFor = null;
	});
	async function comeBack() {
		const r = backFor;
		if (!r?.back) return;
		backBusy = true;
		try {
			const said = await postSaid('/my?/backAfterAll', { id: r.back });
			toast.show({
				message: said.message || `You're back on for ${dayDate(r.date)}. The leaders can see it.`,
				tone: 'ok'
			});
		} catch (e) {
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
		backBusy = false;
		backOpen = false;
	}
</script>

{#snippet row(r: ComingRow, extra: boolean)}
	{@const t = dateTile(r.date)}
	{@const here = ['shoot', 'handed'].includes(r.state) ? [] : (shoots.get(r.date) ?? [])}
	<li class="row" class:extra>
		<a class="main" class:under={r.state === 'handed'} href={r.href}>
			<span class="tile" aria-hidden="true">
				<span class="m">{t.month}</span>
				<span class="d">{t.day}</span>
			</span>
			<span class="text">
				<span class="title">{r.title}</span>
				{#if r.sub}<span class="sub">{r.sub}</span>{/if}
			</span>
			{#if r.words}
				<span class="state s-{r.state}">
					<span class="dot" aria-hidden="true"></span>{r.words}
				</span>
			{/if}
			<span class="visually-hidden">{dayDate(r.date)}</span>
		</a>
		{#if music[r.date] && !r.back}
			<a class="back" href={musicAt(r.date)}>
				Music, {music[r.date] === 1 ? '1 file' : `${music[r.date]} files`}<span
					class="visually-hidden"
				>
					for {dayDate(r.date)}
				</span>
			</a>
		{/if}
		{#each here as s (s.id)}
			<a class="back" href={shootsAt(r.date)}>
				Shoot: {s.title}{s.sub ? `, ${s.sub}` : ''}<span class="visually-hidden">
					on {dayDate(r.date)}
				</span>
			</a>
		{/each}
		{#if r.back}
			<button
				type="button"
				class="back"
				onclick={() => {
					backFor = r;
					backOpen = true;
				}}
			>
				I can make it<span class="visually-hidden"> on {dayDate(r.date)}</span>
			</button>
		{/if}
	</li>
{/snippet}

<div class="groups">
	{#if on.length}
		<HomeSection
			title="Confirmed"
			link={awayLink ? { href: '#away', label: 'Away days' } : undefined}
			hideLinkFrom="lg"
		>
			<ul class="rows">
				{#each shown as r, n (r.key)}{@render row(r, !all && n >= SHOWN)}{/each}
			</ul>
			{#if onemail}
				<button type="button" class="more" onclick={() => onemail(on[0].date)}>
					Email my leader
				</button>
			{/if}
			{#if on.length > SHOWN}
				<button
					type="button"
					class="more"
					class:narrow-only={on.length <= SHOWN_WIDE}
					aria-expanded={all}
					onclick={() => (all = !all)}
				>
					{all ? 'Show fewer' : `Show all ${on.length}`}
				</button>
			{/if}
		</HomeSection>
	{/if}

	{#if handed.length}
		<HomeSection title="You said you can't">
			<ul class="rows">
				{#each handed as r (r.key)}{@render row(r, false)}{/each}
			</ul>
		</HomeSection>
	{/if}
</div>

<ConfirmSheet
	bind:open={backOpen}
	title={backFor ? `Take ${dayDate(backFor.date)} back?` : 'Take it back?'}
	body="You go back on the rota for it. The leaders see it in the hub. Nobody is emailed."
	confirmLabel="Yes, I can make it"
	cancelLabel="Not now"
	busy={backBusy}
	busyLabel="Saving"
	onconfirm={comeBack}
/>

<style>
	.groups {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.row + .row {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	@media (max-width: 1279.98px) {
		.row.extra {
			display: none;
		}
	}
	@media (min-width: 1280px) {
		.more.narrow-only {
			display: none;
		}
	}
	.main {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 3.5rem;
		padding: var(--s-2) var(--s-4);
		color: var(--ink);
		text-decoration: none;
	}
	.main:hover {
		background: var(--sf2);
	}
	.tile {
		flex: none;
		width: var(--s-8);
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: var(--lh-none);
	}
	.m {
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.d {
		margin-top: var(--s-h);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.text {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.title {
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.state {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* "Handed back" is long: on a phone it goes under the job, so the job's name keeps its line. */
	@media (max-width: 479.98px) {
		.under {
			flex-wrap: wrap;
			row-gap: 0;
		}
		.under .text {
			flex-basis: 0;
		}
		.under .state {
			flex-basis: 100%;
			padding-inline-start: calc(var(--s-8) + var(--s-3));
		}
	}
	.dot {
		width: var(--s-2);
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: var(--ok);
	}
	/* Colour always sits beside its word. Only a yes is green; the rest are neutral or amber. */
	.s-standby .dot,
	.s-learning .dot,
	.s-watching .dot,
	.s-shoot .dot,
	.s-event .dot {
		background: var(--sky);
	}
	.s-handed .dot {
		background: var(--warn);
	}
	.back {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		display: block;
		margin: calc(var(--s-1) * -1) var(--s-4) var(--s-3) calc(var(--s-4) + var(--s-8) + var(--s-3));
		font-size: var(--t-sm);
		color: var(--acc);
		padding-block: var(--s-2);
	}
	.back:hover {
		text-decoration: underline;
	}
	.back:focus-visible,
	.more:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
		border-radius: var(--r-xs);
	}
	.more {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		align-self: flex-start;
		padding: var(--s-2) var(--s-1);
		font-size: var(--t-sm);
		color: var(--acc);
	}
	@media (pointer: coarse) {
		.more {
			padding-block: calc((var(--tap) - 1lh) / 2);
			margin-block: calc((1lh - var(--tap)) / 2 + var(--s-2));
		}
	}
	.more:hover {
		text-decoration: underline;
	}
</style>
