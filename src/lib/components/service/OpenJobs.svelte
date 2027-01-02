<script lang="ts">
	// What a leader may fill on one row of the Services list (DESIGN.md "Open places you can press"):
	// a line for each service with something open, its name in the date's column and a button for each
	// job beside it, drawn the way Many weeks draws a gap. A press opens the people who could take it.
	import Icon from '#lib/components/Icon.svelte';
	import { openNote, type OpenJob, type OpenLine } from '#lib/open-jobs.js';

	let {
		lines,
		day,
		now,
		id,
		onpick
	}: {
		lines: OpenLine[];
		/** "Sun, Jan 3": said with each job to a screen reader. */
		day: string;
		/** The job whose people are on screen. */
		now: string;
		id: (at: string, j: OpenJob) => string;
		onpick: (at: string, j: OpenJob) => void;
	} = $props();
</script>

<ul class="lines" aria-label="Open on {day}">
	{#each lines as l (l.at)}
		<li>
			{#if l.at}<span class="at">{l.at}</span>{/if}
			<ul class="jobs">
				{#each l.jobs as j (`${j.team}|${j.job}`)}
					{@const note = openNote(j)}
					<li>
						<button
							type="button"
							aria-haspopup="dialog"
							aria-expanded={now === id(l.at, j)}
							onclick={() => onpick(l.at, j)}
						>
							<Icon name="plus" size={14} />
							<span class="visually-hidden">Fill </span>
							<span class="job">{j.keys.length > 1 ? `${j.keys.length} ` : ''}{j.job}</span>
							<span class="visually-hidden">, {l.at ? `${l.at}, ` : ''}{day}</span>
							{#if note}<span class="note">{note}</span>{/if}
						</button>
					</li>
				{/each}
			</ul>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.lines {
		display: grid;
		gap: var(--s-2);
		padding: 0 var(--s-2) var(--s-3);
	}
	.lines > li {
		display: grid;
		grid-template-columns: 9rem minmax(0, 1fr);
		column-gap: var(--s-4);
		align-items: start;
	}
	.at {
		min-height: var(--btn-h-sm);
		display: flex;
		align-items: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.jobs {
		grid-column: 2;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		min-width: 0;
	}
	.jobs li {
		min-width: 0;
		max-width: 100%;
	}
	button {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-1h);
		max-width: 100%;
		min-height: var(--btn-h-sm);
		padding: var(--s-1) var(--s-3) var(--s-1) var(--s-2h);
		border: 1px dashed currentColor;
		border-radius: var(--r-sm);
		background: none;
		color: var(--warn);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		text-align: start;
		cursor: pointer;
		transition: background-color var(--dur-1);
	}
	@media (hover: hover) {
		button:hover {
			background: var(--warnbg);
		}
	}
	button[aria-expanded='true'] {
		border-style: solid;
		background: var(--warnbg);
	}
	button:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--s-h);
	}
	.job {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.note {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	@container (max-width: 40rem) {
		.lines {
			padding-top: var(--s-1);
		}
		.lines > li {
			grid-template-columns: minmax(0, 1fr);
			row-gap: var(--s-1);
		}
		.jobs {
			grid-column: 1;
		}
		.at {
			min-height: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		button {
			transition: none;
		}
	}
</style>
