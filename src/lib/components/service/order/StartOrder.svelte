<script lang="ts">
	// "Plan this order" (docs/SERVICE-PAGE-PLAN.md section 4 "Starting one"): nothing is made by
	// opening the page. The person picks where to start (the file that came in, the Planning Center
	// plan, the usual order, the last one planned, or empty), the first that exists is picked for
	// them, and one button makes the working copy. Only leaders see it until it is put on the page.
	import { Button } from '#lib/components/ui/index.js';
	import type { StartChoice, StartSource } from '#lib/service-order-edit.js';

	let {
		title,
		starts,
		busy = false,
		onstart
	}: {
		/** "Contemporary, 11:00 am". */
		title: string;
		starts: StartChoice[];
		busy?: boolean;
		onstart: (source: StartSource) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let picked = $state<StartSource>(starts[0]?.source ?? 'blank');
	const name = $derived(`start-${title.replace(/\W+/g, '-').toLowerCase()}`);
</script>

<section class="start" aria-labelledby="{name}-h">
	<div class="intro">
		<h2 id="{name}-h">Plan this order</h2>
		<p>
			Start from one of these and change anything. Only leaders see it until you put it on the page.
		</p>
	</div>
	<fieldset>
		<legend class="sr">Start from</legend>
		{#each starts as c (c.source)}
			<label class="choice" class:on={picked === c.source}>
				<input type="radio" {name} value={c.source} bind:group={picked} />
				<span class="body">
					<span class="label">{c.label}</span>
					<span class="detail">{c.detail}</span>
					{#if c.count}
						<span class="peek">
							{c.count}
							{c.count === 1 ? 'item' : 'items'}: {c.peek.join(', ')}{c.count > c.peek.length
								? ', ...'
								: ''}
						</span>
					{/if}
				</span>
			</label>
		{/each}
	</fieldset>
	<div class="go">
		<Button {busy} busyLabel="Starting" onclick={() => onstart(picked)}>Plan this order</Button>
	</div>
</section>

<style>
	.start {
		display: grid;
		gap: var(--s-4);
		padding-top: var(--s-2);
		max-width: var(--measure-read);
		min-width: 0;
	}
	.intro {
		display: grid;
		gap: var(--s-1);
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	.intro p {
		margin: 0;
		color: var(--ink2);
	}
	fieldset {
		display: grid;
		margin: 0;
		padding: 0;
		border: 0;
		border-top: 1px solid var(--ln);
		min-width: 0;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.choice {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-3) var(--s-2);
		border-bottom: 1px solid var(--ln);
		cursor: pointer;
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.choice:hover {
		background: var(--sf2);
	}
	.choice.on {
		background: var(--accbg);
	}
	input {
		flex: none;
		width: var(--s-5);
		height: var(--s-5);
		margin: 0;
		accent-color: var(--acc);
	}
	input:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.body {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.label {
		font-weight: var(--w-bold);
	}
	.detail,
	.peek {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	@media (prefers-reduced-motion: reduce) {
		.choice {
			transition: none;
		}
	}
</style>
