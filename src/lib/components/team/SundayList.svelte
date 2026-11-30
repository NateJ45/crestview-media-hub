<script lang="ts">
	// "Your next Sundays" on /my: one list of rows (56 to 64px), each the date tile, the service
	// and time, the job as a JobCell on the same line, and "In 8 days" (plus "Confirmed" when
	// said). The whole row is one button that opens the details in place: every job's time and
	// room, the note, and that Sunday's actions. The date shows once (the tile is the date; the
	// button's name says it in words) and standby is the title, never a chip as well.
	import { Button, JobCell, StatusMark } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { appear, listFlip } from '#lib/motion.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import Collapse from './Collapse.svelte';
	import DateTile from './DateTile.svelte';

	let { sundays }: { sundays: SundayCard[] } = $props();

	const uid = $props.id();
	let open = $state<string | null>(null);

	function title(c: SundayCard): string {
		const first = c.jobs[0];
		if (c.away) return 'Away, you told us';
		if (first) {
			if (c.special && c.note) return c.note;
			return `${first.service}${first.time ? ` ${withAmPm(first.time)}` : ''}`;
		}
		if (c.shadow) return `Your first Sunday: watching ${c.shadow.job}`;
		if (c.learning) return 'Learning';
		return c.standby ? 'On standby' : 'On the rota';
	}
</script>

<ul class="sl">
	{#each sundays as c, i (c.id)}
		{@const id = encodeURIComponent(c.id)}
		{@const isOpen = open === c.id}
		<li animate:listFlip in:appear>
			<button
				type="button"
				class="row"
				aria-expanded={isOpen}
				aria-controls="sl-{uid}-{i}"
				onclick={() => (open = isOpen ? null : c.id)}
			>
				<DateTile date={c.date} tone={c.away ? 'none' : (c.jobs[0]?.tone ?? 'none')} />
				<span class="text">
					<strong>{title(c)}</strong>
					<span class="meta">
						<span class="visually-hidden">{longDate(c.date)}.</span>
						{c.when}{#if c.shadow?.buddy}, with {c.shadow
								.buddy}{/if}{#if c.learning && c.jobs.length}, someone learning beside you{/if}
						{#if c.confirmed}<StatusMark>Confirmed</StatusMark>{/if}
					</span>
				</span>
				<span class="jobs">
					{#if !c.away}
						{#each c.jobs as j (j.slot)}<JobCell job={j.tone} name={j.role} />{/each}
					{/if}
				</span>
				<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
			</button>
			<Collapse open={isOpen} id="sl-{uid}-{i}">
				<div class="more">
					{#each c.jobs as j (j.slot)}
						<p class="meta">
							{j.role}: {j.service}{j.time ? ` ${withAmPm(j.time)}` : ''}, {j.room}{j.arrive
								? `. Arrive by ${j.arrive}`
								: ''}
						</p>
					{/each}
					{#if c.note && !(c.special && c.jobs.length)}<p class="meta">{c.note}</p>{/if}
					<div class="acts">
						{#if c.jobs.length && !c.away}
							<Button size="sm" variant="secondary" href="/my/cant-make-it?id={id}">
								I can't make it
							</Button>
							<Button size="sm" variant="quiet" href="/my/checklist?id={id}">Checklist</Button>
						{/if}
						{#if !c.shadow}
							<Button size="sm" variant="quiet" href="/my/calendar.ics?id={id}" download>
								Add to my calendar
							</Button>
						{:else}
							<Button size="sm" variant="quiet" href="/my/first-sunday">
								Read the First Sunday pack
							</Button>
						{/if}
					</div>
				</div>
			</Collapse>
		</li>
	{/each}
</ul>

<style>
	.sl {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.sl > li + li {
		border-top: 1px solid var(--ln);
	}
	/* Four columns, the same in every row: date, words, job, chevron. */
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) var(--job-w) auto;
		grid-template-areas: 'tile text jobs chev';
		align-items: center;
		column-gap: var(--s-3);
		row-gap: var(--s-1);
		width: 100%;
		min-height: 64px;
		padding: var(--s-2) var(--card-pad);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	/* The tile is a little smaller in a row than on its own. */
	.row :global(.tile) {
		width: 48px;
		height: 48px;
	}
	.text {
		grid-area: text;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.jobs {
		grid-area: jobs;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.jobs :global(.jc) {
		min-height: 22px;
		gap: var(--s-2);
	}
	.text strong {
		font-weight: 650;
	}
	.row :global(.tile) {
		grid-area: tile;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px var(--s-3);
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.chev {
		grid-area: chev;
		display: inline-flex;
		color: var(--ink3);
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.row[aria-expanded='true'] .chev {
		transform: rotate(-90deg);
	}
	.more {
		display: grid;
		gap: var(--s-2);
		padding: 0 var(--card-pad) var(--s-4) calc(var(--card-pad) + 48px + var(--s-3));
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-1);
	}
	/* A narrow list: the job moves under the words, still on one line down the list. */
	.sl {
		container-type: inline-size;
	}
	@container (max-width: 30rem) {
		.row {
			grid-template-columns: auto minmax(0, 1fr) auto;
			grid-template-areas:
				'tile text chev'
				'tile jobs chev';
		}
	}
	@media (max-width: 479.98px) {
		.more {
			padding-left: var(--card-pad);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
