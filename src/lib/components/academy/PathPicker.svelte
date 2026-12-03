<script lang="ts">
	// Which job's path to read: one cell per job with its icon, its colour edge, its name and
	// how far along you are in words and a small segmented meter. One is picked at a time
	// (`value`, buttons with aria-pressed). Wide screens lay the cells out in a grid; a phone
	// gets one row that scrolls sideways with a soft fade at the edge.
	import { JobCell, SegMeter } from '../ui/index.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		paths,
		value = $bindable()
	}: {
		paths: { job: string; label: string; tone: string; done: number; total: number }[];
		value: string;
	} = $props();
</script>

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
			<span class="prog">
				<SegMeter
					value={p.done}
					max={p.total}
					label="{p.label} path"
					tone={p.tone as Job}
					hideLabel
					thin
				/>
				<span class="words">{p.done} of {p.total}</span>
			</span>
		</button>
	{/each}
</div>

<style>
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
	.prog {
		display: flex;
		align-items: center;
		gap: var(--s-2);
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
