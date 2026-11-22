<script lang="ts">
	// One later Sunday as a card on the board: the date block, the job in words and colour,
	// the service and time, and a worded Details button that opens the rest in place (every
	// job's arrive time and room, the note, and this Sunday's actions).
	import { Badge, Button, Card, JobCell } from '#lib/components/ui/index.js';
	import { longDate, shortDate, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import Collapse from './Collapse.svelte';
	import DateTile from './DateTile.svelte';

	let { c }: { c: SundayCard } = $props();

	const uid = $props.id();
	let open = $state(false);

	const first = $derived(c.jobs[0]);
	const title = $derived(
		c.away
			? 'Away'
			: first
				? c.special && c.note
					? c.note
					: `${first.service}${first.time ? ` ${withAmPm(first.time)}` : ''}`
				: c.learning
					? 'Learning'
					: c.standby
						? 'On standby'
						: 'On the rota'
	);
	const sub = $derived(
		c.away
			? `${shortDate(c.date)}, you told us`
			: c.learning && first
				? `${shortDate(c.date)}, learning too`
				: shortDate(c.date)
	);
	const id = $derived(encodeURIComponent(c.id));
</script>

<Card as="article" pad="md">
	<div class="top">
		<DateTile date={c.date} tone={c.away ? 'none' : (c.jobs[0]?.tone ?? 'none')} />
		<div class="who">
			<h3>{title}</h3>
			<p class="meta">{sub}</p>
		</div>
	</div>
	{#if c.jobs.length && !c.away}
		<div class="jobs">
			{#each c.jobs as j (j.slot)}<JobCell job={j.tone} name={j.role} />{/each}
		</div>
	{/if}
	<p class="tags">
		{#if c.confirmed}<Badge tone="ok">Confirmed</Badge>{/if}
		{#if c.standby && !c.jobs.length}<Badge>On standby</Badge>{/if}
		{#if c.away}<Badge tone="warn">Away</Badge>{/if}
		<Button
			variant="quiet"
			aria-expanded={open}
			aria-controls="st-{uid}"
			aria-label="{open ? 'Hide' : 'Show'} details for {longDate(c.date)}"
			onclick={() => (open = !open)}
		>
			{open ? 'Hide details' : 'Details'}
		</Button>
	</p>
	<Collapse {open} id="st-{uid}">
		<div class="more">
			{#each c.jobs as j (j.slot)}
				<p class="meta">
					{j.role}: {j.service}{j.time ? ` ${withAmPm(j.time)}` : ''}, {j.room}{j.arrive
						? `. Arrive by ${j.arrive}`
						: ''}
				</p>
			{/each}
			{#if c.note}<p class="meta">{c.note}</p>{/if}
			<div class="acts">
				{#if c.jobs.length && !c.away}
					<Button variant="secondary" href="/my/cant-make-it?id={id}">I can't make it</Button>
					<Button variant="quiet" href="/my/checklist?id={id}">Checklist for this Sunday</Button>
				{/if}
				<Button variant="quiet" href="/my/calendar.ics?id={id}" download>Add to my calendar</Button>
			</div>
		</div>
	</Collapse>
</Card>

<style>
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	h3 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: 650;
	}
	.meta {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
		max-inline-size: 62ch;
	}
	.jobs,
	.tags,
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin: var(--s-3) 0 0;
	}
	.tags {
		justify-content: space-between;
	}
	.more {
		display: grid;
		gap: var(--s-2);
		padding-top: var(--s-2);
	}
</style>
