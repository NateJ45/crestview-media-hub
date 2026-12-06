<script lang="ts">
	// The title block on a booth map print (docs/BOOTH-MAP-PLAN.md, Phase 4): what the sheet is,
	// the map's name, the room, the day it was printed and when the map was last saved. No names
	// of people. Drawn on screen too, quietly, so what is printed is what was read.
	let {
		what,
		name,
		room,
		printed,
		saved
	}: {
		/** "Cable schedule", "Parts list". */
		what: string;
		name: string;
		room: string;
		/** The day, `YYYY-MM-DD`. */
		printed: string;
		/** The map's `updatedAt`. */
		saved: string;
	} = $props();

	const day = (iso: string) => iso.slice(0, 10);
</script>

<dl class="title-block" aria-label="Sheet details">
	<div class="wide">
		<dt>{what}</dt>
		<dd class="main">{name || room}</dd>
	</div>
	<div>
		<dt>Room</dt>
		<dd>{room}</dd>
	</div>
	<div>
		<dt>Printed</dt>
		<dd>{day(printed)}</dd>
	</div>
	<div>
		<dt>Map last saved</dt>
		<dd>{saved ? day(saved) : 'Not saved yet'}</dd>
	</div>
</dl>

<style>
	.title-block {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		margin: 0;
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
	}
	.title-block > div {
		padding: var(--s-2) var(--s-3);
		border-inline-start: 1px solid var(--ln);
		min-width: 0;
	}
	.title-block > div:first-child {
		border-inline-start: 0;
	}
	.wide {
		grid-column: span 2;
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.main {
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	@media print {
		.title-block {
			break-inside: avoid;
		}
	}
</style>
