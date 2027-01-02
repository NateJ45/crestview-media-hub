<script lang="ts">
	// Which job's path to read: one cell per job with its icon, its colour edge, its name, what the
	// job is in plain words (`plainJob`: "ProPresenter" means nothing to somebody new) and how far
	// along you are in words, with a small segmented meter once a step is done. One is picked at a time
	// (`value`, buttons with aria-pressed). Wide screens lay the cells out in a grid; a phone
	// gets one row that scrolls sideways with a soft fade at the edge.
	// `compact` (the page uses it under 720px): one 44px button, "Sound, 3 of 7 steps", that opens
	// a Sheet listing every job as a row (icon tile, name, words, meter), the current one ticked.
	import Icon from '../Icon.svelte';
	import { JobCell, ListRow, Sheet, SegMeter } from '../ui/index.js';
	import { plural } from '#lib/format.js';
	import { plainJob } from '#lib/job-plain.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		paths,
		value = $bindable(),
		compact = false
	}: {
		paths: {
			job: string;
			label: string;
			tone: string;
			done: number;
			total: number;
			level?: string;
		}[];
		value: string;
		compact?: boolean;
	} = $props();

	let sheet = $state(false);
	let from = $state<HTMLElement | null>(null);
	const current = $derived(paths.find((p) => p.job === value) ?? paths[0]);
	// Trained on the rota: the path is finished with, so no step count to contradict it. Not begun:
	// how long it is, never a zero.
	const trained = (p: { level?: string }) => p.level === 'Trained';
	const steps = (p: { done: number; total: number; level?: string }) =>
		trained(p) ? 'Trained' : p.done ? `${p.done} of ${p.total} steps` : plural(p.total, 'step');
</script>

{#if compact}
	{#if current}
		<button
			type="button"
			class="switch"
			aria-haspopup="dialog"
			onclick={(e) => {
				from = e.currentTarget;
				sheet = true;
			}}
		>
			<span class="switch-words">{current.label}, {steps(current)}</span>
			<span class="switch-chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
		</button>
	{/if}
	<Sheet bind:open={sheet} title="Pick a job" {from}>
		<ul class="ui-list">
			{#each paths as p (p.job)}
				<ListRow
					title={p.label}
					meta={[plainJob(p.job), steps(p)].filter(Boolean).join(' · ')}
					metaLines="all"
					sem="job-{p.tone}"
					size="dense"
					selected={value === p.job}
					onclick={() => {
						value = p.job;
						sheet = false;
					}}
				>
					{#snippet trailing()}
						<span class="sheet-meter">
							{#if !trained(p) && p.done}
								<SegMeter
									value={p.done}
									max={p.total}
									label="{p.label} path"
									tone={p.tone as Job}
									hideLabel
									thin
								/>
							{/if}
							{#if value === p.job}<span class="picked">
									<Icon name="check" size={18} stroke={2.6} /><span class="visually-hidden">
										Shown now
									</span>
								</span>{/if}
						</span>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	</Sheet>
{:else}
	<div class="pp" role="group" aria-label="Which job">
		{#each paths as p (p.job)}
			<button
				type="button"
				class="cell"
				aria-pressed={value === p.job}
				style:--jobc="var(--{p.tone}solid)"
				style:--jobbg="var(--{p.tone}bg)"
				onclick={() => (value = p.job)}
			>
				<JobCell job={p.tone as Job} name={p.label} />
				{#if plainJob(p.job)}<span class="what">{plainJob(p.job)}</span>{/if}
				<span class="prog">
					{#if !trained(p) && p.done}
						<SegMeter
							value={p.done}
							max={p.total}
							label="{p.label} path"
							tone={p.tone as Job}
							hideLabel
							thin
						/>
					{/if}
					<span class="words">{steps(p)}</span>
				</span>
			</button>
		{/each}
	</div>
{/if}

<style>
	.switch {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		inline-size: 100%;
		min-height: var(--tap);
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
		text-align: left;
		cursor: pointer;
	}
	.switch:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits outside the button */
	}
	.switch-words {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.switch-chev {
		display: inline-flex;
		flex: none;
		color: var(--ink2);
		transform: rotate(90deg);
	}
	.sheet-meter {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.sheet-meter :global(.sm) {
		inline-size: 5rem;
	}
	.picked {
		display: inline-flex;
		color: var(--acc);
	}
	.pp {
		/* Never widens the page: the row scrolls inside its own width. */
		contain: inline-size;
		display: flex;
		gap: var(--s-2);
		overflow-x: auto;
		/* Room for the ring on a selected cell, which would be clipped otherwise. */
		padding: var(--s-1);
		margin: calc(var(--s-1) * -1);
		scrollbar-width: none;
		overscroll-behavior-x: contain;
		mask-image: linear-gradient(
			to right,
			transparent 0,
			#000 6px,
			#000 calc(100% - 24px),
			transparent 100%
		);
	}
	.pp::-webkit-scrollbar {
		display: none;
	}
	.cell {
		/* The meter's screen-reader words are absolutely placed: keep them inside the cell, so the
		   sideways scroll (not the page) holds them. */
		position: relative;
		flex: none;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		inline-size: 11rem;
		min-height: var(--tap);
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.cell :global(.jc) {
		inline-size: auto;
		min-height: 32px;
	}
	.cell[aria-pressed='true'] {
		background: var(--jobbg);
		--own-shadow: inset 0 0 0 2.5px var(--jobc);
		box-shadow: var(--own-shadow);
	}
	@media (hover: hover) {
		.cell:hover {
			--own-shadow: inset 0 0 0 2px var(--jobc);
			box-shadow: var(--own-shadow);
		}
	}
	.cell:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.cell:active {
		transform: scale(0.98);
	}
	.what {
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	/* At the foot, so six cells with one or two lines of words still line up. */
	.prog {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin-block-start: auto;
	}
	.prog :global(.sm) {
		flex: 1;
		min-width: 0;
	}
	.words {
		flex: none;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	@media (min-width: 720px) {
		.pp {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
			overflow: visible;
			mask-image: none;
		}
		.cell {
			inline-size: auto;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.cell {
			transition: none;
		}
		.cell:active {
			transform: none;
		}
	}
</style>
