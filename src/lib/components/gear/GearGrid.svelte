<script lang="ts">
	// The volunteers' equipment grid: filter chips by job and room, then one card per item
	// (icon, name, state lamp with its word, room). Cards stretch to fill the width and glide
	// to their new places when a filter changes (docs/DESIGN.md "Gear card").
	import { fade } from 'svelte/transition';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import { Card, EmptyState } from '#lib/components/ui/index.js';
	import { gearHref, GEAR_JOBS, GEAR_JOB_WORDS, jobWords, type GearItem } from '#lib/gear.js';
	import { listFlip, prefersReducedMotion } from '#lib/motion.js';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';

	let { items, faults = {} }: { items: GearItem[]; faults?: Record<string, number> } = $props();

	let job = $state('');
	let room = $state('');

	const jobs = $derived(GEAR_JOBS.filter((j) => items.some((i) => i.job === j)));
	const rooms = $derived([...new Set(items.map((i) => i.room).filter(Boolean))].sort());
	const shown = $derived(
		items.filter((i) => (!job || i.job === job) && (!room || i.room === room))
	);
	const quick = () => (prefersReducedMotion() ? 0 : 160);
	const openWords = (n: number) => `${n} open ${n === 1 ? 'fault' : 'faults'}`;
</script>

{#if jobs.length > 1 || rooms.length > 1}
	<div class="filters">
		{#if jobs.length > 1}
			<fieldset>
				<legend>Job</legend>
				<ChoiceChip
					type="radio"
					name="gear-job"
					value=""
					label="All jobs"
					checked={job === ''}
					onchange={() => (job = '')}
				/>
				{#each jobs as j (j)}
					<ChoiceChip
						type="radio"
						name="gear-job"
						value={j}
						label={GEAR_JOB_WORDS[j]}
						checked={job === j}
						onchange={() => (job = j)}
					/>
				{/each}
			</fieldset>
		{/if}
		{#if rooms.length > 1}
			<fieldset>
				<legend>Room</legend>
				<ChoiceChip
					type="radio"
					name="gear-room"
					value=""
					label="All rooms"
					checked={room === ''}
					onchange={() => (room = '')}
				/>
				{#each rooms as r (r)}
					<ChoiceChip
						type="radio"
						name="gear-room"
						value={r}
						label={r}
						checked={room === r}
						onchange={() => (room = r)}
					/>
				{/each}
			</fieldset>
		{/if}
	</div>
{/if}

<p class="visually-hidden" role="status">{shown.length} items shown</p>

{#if shown.length === 0}
	<Card>
		<EmptyState title={items.length ? 'Nothing matches' : 'No gear listed yet'} icon="list">
			{items.length
				? 'Try another job or room.'
				: 'A coordinator adds the equipment under Setup, then it shows here.'}
		</EmptyState>
	</Card>
{:else}
	<ul class="grid">
		{#each shown as item (item.id)}
			<li animate:listFlip in:fade={{ duration: quick() }}>
				<a class="gc sweep" class:out={item.state === 'out'} href={gearHref(item.id)}>
					<GearTile kind={item.kind} job={item.job} />
					<span class="text">
						<span class="name">{item.name}</span>
						<span class="meta">{item.room || 'No room set'} · {jobWords(item.job)}</span>
						<span class="lamps">
							<GearState state={item.state} />
							{#if faults[item.id]}<span class="open">{openWords(faults[item.id])}</span>{/if}
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3) var(--s-6);
	}
	fieldset {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		float: left;
		margin-right: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 700;
		line-height: var(--btn-h);
		color: var(--ink2);
	}
	@media (max-width: 600px) {
		.filters {
			flex-direction: column;
			gap: var(--s-2);
		}
		fieldset {
			flex-wrap: nowrap;
			overflow-x: auto;
			padding: 3px;
			scrollbar-width: none;
			mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
		}
		fieldset > :global(*) {
			flex: none;
		}
		legend {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		min-width: 0;
	}
	.gc {
		flex: 1;
		display: flex;
		align-items: flex-start;
		gap: var(--s-4);
		min-width: 0;
		padding: var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		color: var(--ink);
		text-decoration: none;
		transition:
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	.gc.out {
		box-shadow:
			inset 0 0 0 2px var(--ink),
			var(--e-1);
	}
	@media (hover: hover) {
		.gc:hover {
			box-shadow: var(--e-2);
			transform: translateY(var(--lift));
		}
	}
	.gc:active {
		transform: scale(0.985);
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.name {
		font-size: var(--t-md);
		font-weight: 700;
		line-height: 1.25;
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.lamps {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-top: var(--s-2);
	}
	.open {
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--warn);
	}
</style>
