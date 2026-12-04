<script lang="ts">
	// "Big cue": one job's cue on a whole screen, to read from across the booth. A colour bar in
	// the job's colour, the job's name, the cue in very large type, and under it what is on and
	// what is next. It follows the run (a new cue fades in) and closes with the button or Esc.
	// The word "Your cue" and the job name always sit beside the colour. docs/DESIGN.md "Live Sunday".
	import Icon from '../Icon.svelte';
	import { cueFor, runItems, nextIndex } from '#lib/live-run.js';
	import { JOB_ICON, JOB_NAMES } from '#lib/cue-grid.js';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';
	import type { JobTone } from '#lib/team.js';
	import { cueIn } from './cue-motion.js';

	let {
		lr,
		jobs,
		open = $bindable(false)
	}: { lr: LiveRunClient; jobs: JobTone[]; open: boolean } = $props();

	let dialog = $state<HTMLDialogElement>();
	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});
	// The run ended or this person has no job on it: nothing left to show.
	$effect(() => {
		if (open && (lr.state.run?.state !== 'live' || !jobs.length)) open = false;
	});

	const run = $derived(lr.state.run);
	const items = $derived(run ? runItems(run.order) : []);
	const current = $derived(run ? items[run.current] : undefined);
	const upNext = $derived(run ? nextIndex(run.current, run.standby, items.length) : 0);
	const next = $derived(items[upNext]);
	const jobWord = $derived(jobs.map((j) => JOB_NAMES[j]).join(' and '));
	const cue = $derived(cueFor(current, jobs));
	const nextCue = $derived(cueFor(next, jobs));
	const standby = $derived(run?.standby !== null && run?.standby !== undefined);
</script>

<dialog
	bind:this={dialog}
	class="big num-mono"
	aria-label="Big cue for {jobWord}"
	onclose={() => (open = false)}
	style:--jc="var(--{jobs[0] ?? 'sound'})"
>
	{#if run && current}
		<div class="bar" aria-hidden="true"></div>
		<div class="in">
			<header>
				<p class="who">
					<Icon name={JOB_ICON[jobs[0] ?? 'sound']} size={28} stroke={2.4} />
					<span>Your cue, {jobWord}</span>
				</p>
				<button type="button" class="x" onclick={() => (open = false)}>Close</button>
			</header>
			{#key `${run.id}-${run.current}`}
				<div class="cuebox" in:cueIn>
					<p class="cue" class:calm={!cue}>{cue ?? 'Stay as you are'}</p>
					<p class="on">
						<span class="tagw">On now</span>
						{current.n}. {current.title}
					</p>
				</div>
			{/key}
			{#key `${run.id}-${upNext}`}
				<div class="nextbox" in:cueIn>
					<p class="tagw">{standby ? 'Standby' : 'Next'}</p>
					<p class="nt">{next ? `${next.n}. ${next.title}` : 'End of service'}</p>
					{#if next}<p class="nc">{nextCue ?? 'Nothing new for you'}</p>{/if}
				</div>
			{/key}
			<p class="visually-hidden" aria-live="assertive">On now: {current.title}. {cue ?? ''}</p>
		</div>
	{/if}
</dialog>

<style>
	.big {
		position: fixed;
		inset: 0;
		width: 100%;
		max-width: none;
		height: 100%;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--sf);
		color: var(--ink);
		display: none;
		flex-direction: column;
	}
	.big[open] {
		display: flex;
	}
	/* Opens and closes with a short fade and settle, never a snap (DESIGN.md "Motion"). */
	@media (prefers-reduced-motion: no-preference) {
		.big {
			opacity: 0;
			scale: 0.98;
			transition:
				opacity var(--dur-swap) var(--ease-out),
				scale var(--dur-swap) var(--ease-out),
				display var(--dur-swap) allow-discrete,
				overlay var(--dur-swap) allow-discrete;
		}
		.big[open] {
			opacity: 1;
			scale: 1;
		}
		@starting-style {
			.big[open] {
				opacity: 0;
				scale: 0.98;
			}
		}
	}
	.bar {
		flex: none;
		height: 2rem;
		background: var(--jc);
	}
	.in {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--s-4);
		min-height: 0;
		padding: var(--s-4) var(--s-5) calc(var(--s-5) + env(safe-area-inset-bottom));
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.who :global(svg) {
		color: var(--jc);
	}
	.x {
		min-height: 3.5rem;
		padding: 0 var(--s-5);
		border: 3px solid var(--acc);
		border-radius: var(--r-btn);
		background: var(--sf);
		color: var(--acc);
		font: inherit;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.x:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	/* The cue: as big as the screen allows, in a box that never changes height. */
	.cuebox {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		justify-content: center;
		gap: var(--s-4);
		min-height: 0;
		padding: var(--s-5);
		border-radius: var(--r-lg);
		border-left: 0.75rem solid var(--jc);
		background: color-mix(in srgb, var(--jc) 12%, var(--sf));
	}
	.cue {
		margin: 0;
		font-size: clamp(
			2.75rem,
			12vw,
			5.5rem
		); /* raw-ok: booth-screen cue, bigger than any text token */
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 6;
		line-clamp: 6;
		overflow: hidden;
	}
	.cue.calm {
		color: var(--ink2);
	}
	.on {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.tagw {
		display: inline-block;
		margin-right: var(--s-2);
		padding: var(--s-h) var(--s-2h);
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--btnink);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.nextbox {
		flex: none;
		display: grid;
		gap: var(--s-1);
		padding: var(--s-3) var(--s-4);
		border: 3px dashed var(--ln2);
		border-radius: var(--r-lg);
		min-height: 7.5rem;
		align-content: start;
	}
	.nextbox .tagw {
		justify-self: start;
		margin: 0;
		background: transparent;
		box-shadow: inset 0 0 0 2px var(--ink); /* raw-ok: ring in the per-instance colour; no ring token takes a variable colour */
		color: var(--ink);
	}
	.nt {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
	}
	.nc {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	@media (min-width: 1024px) {
		.in {
			padding: var(--s-6) var(--s-8);
		}
		.cue {
			font-size: clamp(
				3.5rem,
				7vw,
				7rem
			); /* raw-ok: booth-screen cue, bigger than any text token */
		}
	}
</style>
