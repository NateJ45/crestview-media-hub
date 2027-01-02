<script lang="ts">
	// What the side panel holds when somebody presses a place or a name they may not change (DESIGN.md
	// "Who to ask"): "I'll do it" when the place is theirs to take, the person's answer and page when a
	// name was pressed, then who can change it and a way to write to them. Read when it opens.
	import { Button, LoadProblem, Skeleton, StatusChip } from '#lib/components/ui/index.js';
	import type { PlaceHelp } from '#lib/place-help.js';
	import { servicePath, type PersonSeat } from '#lib/service-page.js';
	import { takeJob } from '#lib/take-job.js';
	import { readPart } from '#lib/time-limit.js';
	import LeaderAsk from './LeaderAsk.svelte';

	let {
		date,
		team,
		label,
		about,
		rowId = '',
		seat = null,
		ondone
	}: {
		date: string;
		/** The card's team (`CardTeam`) and its name. */
		team: string;
		label: string;
		/** "Sound, Sun, Jan 10, Traditional": the first line of a message about it. */
		about: string;
		/** The name that was pressed, and its rota row; an open place has neither. */
		rowId?: string;
		seat?: PersonSeat | null;
		ondone: () => void;
	} = $props();

	let help = $state.raw<PlaceHelp | null>(null);
	let failed = $state(false);
	let busy = $state('');

	async function read() {
		failed = false;
		const q = new URLSearchParams({ team, ...(seat ? { row: rowId, seat: seat.key } : {}) });
		try {
			help = await readPart<PlaceHelp>(`${servicePath(date)}/who?${q}`);
		} catch {
			failed = true;
		}
	}
	$effect(() => {
		void read();
	});

	async function take(j: PlaceHelp['take'][number]) {
		if (busy) return;
		busy = j.slot;
		if (await takeJob(j)) ondone();
		busy = '';
	}
	const first = $derived(seat?.name.split(/\s+/)[0] ?? '');
</script>

{#if seat}
	<p class="said">
		<StatusChip
			state={seat.mark === 'yes' ? 'state-confirmed' : 'state-not-yet'}
			label={seat.mark === 'yes' ? 'Said yes' : 'Not answered yet'}
			variant="text"
		/>
		{#if help?.profile}<a href={help.profile}>{first} in People</a>{/if}
	</p>
{/if}
{#if help}
	{#each help.take as j (j.slot)}
		<div class="yours">
			<p>You are trained for {j.job} and free that day.</p>
			<Button busy={busy === j.slot} onclick={() => take(j)}>I'll do it</Button>
		</div>
	{/each}
	<LeaderAsk {label} {help} {about} first={!seat && !help.take.length} onsent={ondone} />
{:else if failed}
	<LoadProblem words="That did not load. Check your connection." retry={read} />
{:else}
	<Skeleton variant="rows" lines={3} label="Finding who can change this" />
{/if}

<style>
	p {
		margin: 0;
	}
	.said {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-4);
		margin-bottom: var(--s-4);
	}
	.said a {
		padding-block: var(--s-2);
		color: var(--acc);
		font-size: var(--t-sm);
	}
	.yours {
		display: grid;
		justify-items: start;
		gap: var(--s-3);
		margin-bottom: var(--s-5);
		padding-bottom: var(--s-5);
		border-bottom: 1px solid var(--ln);
	}
</style>
