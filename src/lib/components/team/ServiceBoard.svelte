<script lang="ts">
	// One service's board on This Sunday: a header of fixed structure (service and time, room,
	// how many have said "I'll be there") and station tiles, the same tile as the order page's
	// cue grid. A board has ceil(stations / 2) columns, so two stations stack in one column and
	// four sit two by two; every board is two tile rows, and every tile is the same height. Your
	// own tile is outlined and tagged "Yours"; its checklist lives in the page's inspector. A lamp
	// that changes because the rota did glows once. docs/DESIGN.md "Cue grid and station tiles".
	import Icon from '../Icon.svelte';
	import Avatar from '../ui/Avatar.svelte';
	import CueTile from '../ui/CueTile.svelte';
	import SegMeter from '../ui/SegMeter.svelte';
	import { JOB_ICON, boardColumns, lastSpan } from '#lib/cue-grid.js';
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
		time,
		room,
		kind,
		members,
		lit = []
	}: {
		title: string;
		/** "9:00 am". */
		time: string;
		/** "Middle Sanctuary". */
		room: string;
		/** The service colour token: svcC or svcT. */
		kind: string;
		members: Member[];
		/** Roles whose lamp just changed. */
		lit?: string[];
	} = $props();

	const sum = $derived(stationSummary(members));
	const cols = $derived(boardColumns(members.length));
</script>

<section
	class="sboard"
	style:--svc="var(--{kind})"
	style:--cols={cols}
	style:--span-wide={lastSpan(members.length, cols)}
	style:--span-narrow={lastSpan(members.length, 2)}
	aria-label="{title}, {time}, {room}"
>
	<header class="bh">
		<div class="l1">
			<h2>{title}</h2>
			<p class="time"><Icon name="clock" size={16} stroke={2.3} />{time}</p>
		</div>
		<p class="room">{room}</p>
		<div class="gauge">
			{#if sum.filled > 0}
				<SegMeter thin value={sum.confirmed} max={sum.filled} label="Confirmed" unit="" />
			{/if}
		</div>
	</header>
	<ul class="stations">
		{#each members as m, i (m.role + i)}
			{@const state = stationState(m)}
			<li class="cell" style:--n={Math.min(i, 8)}>
				<CueTile
					as="div"
					color="var(--{m.tone})"
					icon={JOB_ICON[m.tone]}
					label={m.role}
					lamp={STATION_WORDS[state]}
					lampState={state}
					tag={m.you ? 'Yours' : undefined}
					tagIcon={m.you ? 'user' : undefined}
					you={m.you}
					lit={lit.includes(m.role)}
				>
					<span class="who">
						<Avatar name={m.needed ? '?' : m.name} size={32} />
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
	/* The same three rows on every board, so the tiles start at the same height. */
	.bh {
		display: grid;
		gap: 2px;
		padding-top: var(--s-1);
	}
	.l1 {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-3);
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: 700;
		line-height: 1.2;
	}
	.time,
	.room {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.gauge {
		min-height: 2rem;
		padding-top: var(--s-1);
	}
	@container pa (max-width: 40rem) {
		.sboard {
			gap: var(--s-2);
		}
		/* Name and time on one row, the room and the confirmed gauge on the next. */
		.bh {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			gap: 2px var(--s-3);
		}
		.l1 {
			grid-column: 1 / -1;
		}
		.gauge {
			min-height: 0;
			padding-top: 0;
		}
	}
	.stations {
		flex: 1;
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 8px;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-auto-rows: minmax(6rem, 1fr);
		align-items: stretch;
	}
	.cell {
		display: flex;
		min-width: 0;
		min-height: 0;
	}
	.cell:last-child {
		grid-column: span var(--span-narrow);
	}
	/* Room for the proportional columns: from the page's own width, not the window's. */
	@container pa (min-width: 40rem) {
		.stations {
			grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
			grid-auto-rows: minmax(7rem, 1fr);
		}
		.cell:last-child {
			grid-column: span var(--span-wide);
		}
	}
	.who {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-width: 0;
		text-align: left;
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
