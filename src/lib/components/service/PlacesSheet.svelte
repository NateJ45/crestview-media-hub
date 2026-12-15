<script lang="ts">
	// Many weeks, for a leader: one date's places in a sheet (opened from a day card's button or its
	// context menu). The places come from the service page itself (`preloadData` of that date's
	// address: the same load, the same leader part, so what a leader may fill is decided there), and
	// a row opens the same Fill panel the service page uses (`LeadFill`), which posts the actions
	// that already exist (`fillNow`, `slot`, `ask`, `bandSlot`) to that date's page. No new action.
	import { preloadData } from '$app/navigation';
	import { Button, Sheet, StatusChip } from '#lib/components/ui/index.js';
	import { dayDate } from '#lib/team.js';
	import type { PeoplePart, ServiceBlock } from '#lib/service-page.js';
	import type { LeadPart, LeadSeat } from '#lib/service-lead.js';
	import LeadFill from './LeadFill.svelte';

	let { date = $bindable(null) }: { date?: string | null } = $props();

	let open = $state(false);
	let phase = $state<'loading' | 'ready' | 'none'>('loading');
	let blocks = $state<ServiceBlock[]>([]);
	let lead = $state<LeadPart | null>(null);

	const path = $derived(date ? `/my/schedule/${date}` : '');

	$effect(() => {
		if (!date) {
			open = false;
			return;
		}
		const d = date;
		open = true;
		phase = 'loading';
		blocks = [];
		lead = null;
		let live = true;
		(async () => {
			const r = await preloadData(`/my/schedule/${d}`);
			if (!live) return;
			if (r.type !== 'loaded' || r.status !== 200) return void (phase = 'none');
			const data = r.data as { people?: PeoplePart | null; lead?: Promise<LeadPart | null> | null };
			const l = data.lead ? await data.lead.catch(() => null) : null;
			if (!live) return;
			blocks = data.people?.services ?? [];
			lead = l;
			phase = l && blocks.length ? 'ready' : 'none';
		})().catch(() => live && (phase = 'none'));
		return () => {
			live = false;
		};
	});
	// Closing the sheet (Esc, Close, the backdrop) clears the date, so the same card can open it again.
	$effect(() => {
		if (!open && !fillOpen) date = null;
	});

	const seatOf = (b: ServiceBlock, key: string): LeadSeat | null =>
		lead?.seats[`${b.rowId}|${key}`] ?? null;
	const where = (b: ServiceBlock) => `${b.title}${b.time ? `, ${b.time}` : ''}`;

	let fillOpen = $state(false);
	let fillSeat = $state<LeadSeat | null>(null);
	let fillTitle = $state('');
	let fillWho = $state('');
	function pick(b: ServiceBlock, s: { key: string; job: string; name: string }, seat: LeadSeat) {
		fillSeat = seat;
		fillTitle = `${s.job}, ${where(b)}`;
		fillWho = s.name;
		open = false;
		fillOpen = true;
	}
	// The Fill panel closing (done or dismissed) ends the visit.
	$effect(() => {
		if (!fillOpen && !open) date = null;
	});
</script>

<Sheet
	bind:open
	title={date ? dayDate(date) : 'Places'}
	subtitle="Fill an open place, or change who is on it"
>
	{#if phase === 'loading'}
		<p class="note" aria-live="polite">Loading the places.</p>
	{:else if phase === 'none'}
		<p class="note">
			There are no places here you can change. <a href={path}>Open the service page</a>.
		</p>
	{:else}
		<div class="places">
			{#each blocks as b (b.id)}
				{@const rows = b.cards.flatMap((c) =>
					c.seats.flatMap((s) => {
						const seat = seatOf(b, s.key);
						return seat ? [{ s, seat }] : [];
					})
				)}
				{#if rows.length}
					<section aria-label={where(b)}>
						<h3>{where(b)}</h3>
						<ul>
							{#each rows as { s, seat } (s.key)}
								<li>
									<span class="job">{s.job}</span>
									<span class="who">
										{#if s.name}{s.name}{:else}<StatusChip
												state="state-needed"
												variant="dashed"
											/>{/if}
									</span>
									<Button
										variant={s.name ? 'quiet' : 'secondary'}
										size="sm"
										onclick={() => pick(b, s, seat)}
									>
										{s.name ? 'Change' : 'Fill'}<span class="visually-hidden"> {s.job}</span>
									</Button>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
			{/each}
			<a class="all" href={path}>Open this service</a>
		</div>
	{/if}
</Sheet>

<LeadFill bind:open={fillOpen} seat={fillSeat} title={fillTitle} who={fillWho} {path} />

<style>
	.note {
		margin: 0;
		color: var(--ink2);
	}
	.places {
		display: grid;
		gap: var(--s-4);
	}
	h3 {
		margin: 0 0 var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: grid;
		grid-template-columns: minmax(min-content, 8rem) minmax(
				0,
				1fr
			) auto; /* raw-ok: job, name, action */
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		border-bottom: var(--ring-w-1) solid var(--ln);
	}
	.job {
		font-weight: var(--w-semi);
	}
	.who {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.all {
		justify-self: start;
		color: var(--acc);
	}
</style>
