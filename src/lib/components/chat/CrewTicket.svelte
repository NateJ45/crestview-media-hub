<script lang="ts">
	// The top of a Sunday crew room (DESIGN.md "Chat", "Crew rooms"): an event ticket. A date
	// stub, then the service, its start time and room, and a lamp with a word for where the room
	// stands (open, read only after pack-down, archived). Never red or green: none of these is a
	// fault or a live state, so the lamp is the accent while open and the quiet grey after.
	// The phase comes from `crewRoomPhase` (service-day.ts) through the page; nothing here reads
	// a clock.
	import { serviceName } from '#lib/catalog.js';
	import type { CrewTicket } from '#lib/chat-crew.js';
	import { PHASE_WORDS } from '#lib/chat-crew.js';
	import { changed } from '#lib/motion.js';
	import { dateTile, withAmPm } from '#lib/team.js';
	import Icon from '../Icon.svelte';

	let { ticket }: { ticket: CrewTicket } = $props();

	const tile = $derived(dateTile(ticket.date));
	const phase = $derived(ticket.phase === 'early' ? 'open' : ticket.phase);
</script>

<div
	class="ticket"
	role="group"
	aria-label="{serviceName(ticket.service)} service, {ticket.dateWords}"
>
	<div class="stub" aria-hidden="true">
		<span class="mon">{tile.month}</span>
		<span class="day">{tile.day}</span>
	</div>
	<div class="body">
		<div class="top">
			<p class="svc">{serviceName(ticket.service)}</p>
			<span class="lamp {phase}" use:changed>
				<span class="mark" aria-hidden="true"></span>{PHASE_WORDS[phase]}
			</span>
		</div>
		<p class="facts">
			<span class="fact">
				<Icon name="calendar" size={14} />
				<span>{ticket.dateWords}</span>
			</span>
			{#if ticket.time}
				<span class="fact">
					<Icon name="clock" size={14} />
					<span class="num">{withAmPm(ticket.time)}</span>
				</span>
			{/if}
			<span class="fact">
				<Icon name="flag" size={14} />
				<span>{ticket.room}</span>
			</span>
		</p>
	</div>
</div>

<style>
	/* A ticket: the stub and the body split by a dashed tear line, one hairline frame. */
	.ticket {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: var(--s-3) var(--s-4) 0;
		padding: var(--s-2) var(--s-3) var(--s-2) 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
	}
	/* Service and lamp on one line while they fit; the lamp wraps under the name when not. */
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
	}
	.stub {
		flex: none;
		display: grid;
		place-items: center;
		align-content: center;
		min-width: var(--s-12);
		align-self: stretch;
		padding-inline: var(--s-3);
		border-inline-end: 1px dashed var(--ln); /* raw-ok: the ticket's tear line */
		color: var(--acc);
		line-height: var(--lh-none);
	}
	.mon {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
	}
	.day {
		font-family: var(--font-num);
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
	}
	.body {
		flex: 1;
		min-width: 0;
	}
	.svc {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-h) var(--s-3);
		margin: var(--s-h) 0 0;
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.fact {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		white-space: nowrap;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	/* The lamp: square, a mark and a word, like the booth's tally lamps but never a live colour. */
	.lamp {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--s-8);
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-xs);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		transition:
			background-color var(--dur-swap) var(--press),
			color var(--dur-swap) var(--press);
	}
	.mark {
		flex: none;
		width: var(--s-2);
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: currentColor;
	}
	.lamp.open {
		background: var(--accbg);
		color: var(--acc);
	}
	.lamp.over,
	.lamp.archived {
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
	}
	.lamp.over .mark,
	.lamp.archived .mark {
		background: transparent;
		box-shadow: inset 0 0 0 2px currentColor; /* raw-ok: an outlined mark, "off" */
	}
	@media (prefers-reduced-motion: reduce) {
		.lamp {
			transition: none;
		}
	}
</style>
