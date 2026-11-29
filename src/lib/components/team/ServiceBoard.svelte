<script lang="ts">
	// One service's board on This Sunday: a header bar (service, time, room, how many have said
	// "I'll be there") and station tiles of equal height, the same tile as the order page's cue
	// grid. Your own tile is outlined and tagged "Yours"; its checklist lives in the page's
	// inspector, so the tiles stay equal. A lamp that changes because the rota did glows once.
	// docs/DESIGN.md "Cue grid and station tiles".
	import Icon from '../Icon.svelte';
	import Avatar from '../ui/Avatar.svelte';
	import CueTile from '../ui/CueTile.svelte';
	import SegMeter from '../ui/SegMeter.svelte';
	import { JOB_ICON, lastSpan } from '#lib/cue-grid.js';
	import { STATION_WORDS, stationState, stationSummary } from '#lib/console.js';
	import type { JobTone } from '#lib/team.js';

	interface Member {
		role: string;
		tone: JobTone;
		name: string;
		needed: boolean;
		confirmed: boolean;
		you: boolean;
	}

	let {
		title,
		figure,
		kind,
		members,
		lit = []
	}: {
		title: string;
		/** "9:00 am, Middle Sanctuary". */
		figure: string;
		/** The service colour token: svcC or svcT. */
		kind: string;
		members: Member[];
		/** Keys of stations whose lamp just changed (see `keyOf`), as the page builds them. */
		lit?: string[];
	} = $props();

	const sum = $derived(stationSummary(members));
	let width = $state(0);
	// How many tiles fit in a row, so an odd last tile can span the leftover columns.
	const MIN = 120;
	const GAP = 8;
	const cols = $derived(
		Math.max(1, Math.min(members.length, Math.floor((width + GAP) / (MIN + GAP)) || 1))
	);
	const span = $derived(lastSpan(members.length, cols));
</script>

<section class="sboard" style:--svc="var(--{kind})" aria-label="{title}, {figure}">
	<header class="bh">
		<h2>{title}</h2>
		<p class="when"><Icon name="clock" size={16} stroke={2.3} />{figure}</p>
		{#if sum.filled > 0}
			<div class="gauge">
				<SegMeter
					thin
					value={sum.confirmed}
					max={sum.filled}
					label="Said I'll be there"
					unit="confirmed"
				/>
			</div>
		{/if}
	</header>
	<ul class="stations" bind:clientWidth={width}>
		{#each members as m, i (m.role + i)}
			{@const state = stationState(m)}
			<li
				class="cell"
				style:--n={Math.min(i, 8)}
				style:grid-column={i === members.length - 1 && span > 1 ? `span ${span}` : undefined}
			>
				<CueTile
					as="div"
					color="var(--{m.tone})"
					icon={JOB_ICON[m.tone]}
					label={m.role}
					lamp={STATION_WORDS[state]}
					lampState={state}
					tag={m.you ? 'Yours' : undefined}
					tagIcon={m.you ? 'user' : undefined}
					tagColor="var(--{m.tone})"
					you={m.you}
					lit={lit.includes(m.role)}
				>
					<span class="who">
						<Avatar name={m.needed ? '?' : m.name} size={40} />
						<span class="nm">
							{m.needed ? 'Someone needed' : m.you ? `You (${m.name})` : m.name}
						</span>
					</span>
				</CueTile>
			</li>
		{/each}
	</ul>
</section>

<style>
	.sboard {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		height: 100%;
		min-width: 0;
		padding: var(--s-3) var(--s-4) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow:
			inset 0 4px 0 var(--svc),
			var(--e-1);
	}
	.bh {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-4);
		padding-top: var(--s-1);
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: 700;
	}
	.when {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.gauge {
		flex: 1 1 11rem;
		min-width: 0;
		max-width: 18rem;
		margin-left: auto;
	}
	.stations {
		flex: 1;
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 8px;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr));
		grid-auto-rows: minmax(6.75rem, 1fr);
		align-items: stretch;
	}
	.cell {
		display: flex;
		min-width: 0;
		min-height: 0;
	}
	.cell :global(.inner) {
		padding-top: 1.25rem;
	}
	.who {
		display: grid;
		justify-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.nm {
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: var(--t-md);
		font-weight: 700;
		line-height: 1.2;
	}
	@media (prefers-reduced-motion: no-preference) {
		.cell {
			animation: settle var(--dur-3) var(--ease-out) both;
			animation-delay: calc(var(--n, 0) * 40ms);
		}
	}
	@keyframes settle {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
</style>
