<script lang="ts">
	// The shoot board's Pipeline view (docs/CREATIVE-TOOLS-PLAN.md part 2, DESIGN.md "Shoot
	// board"): one row per recent shoot, read only. A row is the date tile, the title, one summary
	// chip ("Waiting on releases") and the six steps as a run of lamps, each a shape and a word
	// with its count under it ("12 uploaded"). Three across on a phone (two under 480px), all six
	// in a line joined by a rule from 1024px. Never red: a step not reached is the neutral "Not
	// yet" outline, a held picture is a count ("2 held"), and nothing says who did what.
	import { StatusChip } from '#lib/components/ui/index.js';
	import DateTile from '#lib/components/team/DateTile.svelte';
	import type { PipeLamp, Pipeline } from '#lib/shoot-pipeline.js';

	let {
		rows
	}: {
		rows: {
			id: string;
			date: string;
			title: string;
			when: string;
			/** "Upload by Sunday 27 December" or "Was due ...", empty with no date. */
			uploadWords?: string;
			pipeline: Pipeline;
		}[];
	} = $props();

	const LAMP: Record<PipeLamp, string> = {
		done: 'state-done',
		part: 'state-waiting',
		none: 'state-not-yet'
	};
	const summaryState = (p: Pipeline) =>
		p.waiting ? 'state-waiting' : p.furthest === 'posted' ? 'state-done' : 'state-not-yet';
</script>

<ul class="ui-list pipes" aria-label="Recent shoots, where their pictures have got to">
	{#each rows as r (r.id)}
		<li class="pipe" id="pipe-{r.id}" data-tour={r === rows[0] ? 'shoot-pipeline' : undefined}>
			<div class="head">
				<DateTile date={r.date} tone="none" />
				<div class="what">
					<h3 class="t">{r.title}</h3>
					<p class="when">{r.when}{r.uploadWords ? `. ${r.uploadWords}` : ''}</p>
				</div>
				<StatusChip state={summaryState(r.pipeline)} label={r.pipeline.summary} />
			</div>
			<ol
				class="steps"
				aria-label="Steps for {r.title}"
				data-tour={r === rows[0] ? 'shoot-pipeline-steps' : undefined}
			>
				{#each r.pipeline.steps as s (s.key)}
					<li
						class="step"
						data-lamp={s.lamp}
						aria-current={r.pipeline.waiting === s.key ? 'step' : undefined}
					>
						<StatusChip variant="text" state={LAMP[s.lamp]} label={s.label} detail={s.words} />
					</li>
				{/each}
			</ol>
		</li>
	{/each}
</ul>

<style>
	.pipes {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.pipe {
		min-width: 0;
		display: grid;
		gap: var(--s-3);
		padding: var(--gutter);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.what {
		flex: 1 1 12rem; /* raw-ok: title column basis before the chip wraps */
		min-width: 0;
	}
	.t {
		margin: 0;
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	.when {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2) var(--s-3);
	}
	.step {
		min-width: 0;
		padding-top: var(--s-2);
		border-top: 2px solid var(--ln);
	}
	/* The step a leader can move on next: a heavier rule in ink, beside its word. */
	.step[aria-current='step'] {
		border-top-color: var(--ink2);
	}
	.step[data-lamp='done'] {
		border-top-style: solid;
		border-top-color: var(--ink2);
	}
	.step[data-lamp='none'] {
		border-top-style: dashed;
	}
	@media (min-width: 480px) {
		.steps {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.steps {
			grid-template-columns: repeat(6, minmax(0, 1fr));
			gap: 0 var(--s-1);
		}
	}
</style>
