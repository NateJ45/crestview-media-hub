<script lang="ts">
	// Reading progress around a guide's or lesson's body (README "Reading progress", DESIGN.md
	// "Reading progress"): a slim line with the percent and a word under the header that stays
	// at the top of the window while you read (sticky inside this wrapper, so it leaves when the
	// body ends; --read-top clears a sticky bar above it), "Pick up where you left off" for a
	// returning reader, and the tracker that saves the furthest point and the place. The prompt
	// is inline, never an overlay. Own numbers only; "Not started" is calm.
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { isRead, offerResume, READ_AT_PERCENT, readWord, type Reading } from '#lib/reading.js';
	import { goToBlock, readingTracker } from './readingTracker.js';

	let {
		page,
		course = null,
		reading,
		children
	}: {
		page: string;
		course?: string | null;
		/** What is stored for this reader, or null the first time. */
		reading: Reading | null;
		children: Snippet;
	} = $props();

	let body = $state<HTMLElement>();
	// How far this visit has got; what shows is never below what is stored (so the first
	// render, on the server too, already has the reader's percent).
	let live = $state(0);
	let dismissed = $state(false);

	// A new page (prev / next in place): this visit starts again.
	$effect(() => {
		void page;
		live = 0;
		dismissed = false;
	});

	const percent = $derived(Math.max(reading?.percent ?? 0, live));
	const readNow = $derived(isRead(reading) || percent >= READ_AT_PERCENT);
	const resume = $derived(!dismissed && offerResume(reading) && !readNow);
	const word = $derived(readNow ? 'Read' : readWord({ percent, readAt: null }));

	function grow(p: number) {
		live = p;
	}

	function pickUp() {
		if (body && reading) goToBlock(body, reading.atBlock, prefersReducedMotion());
		dismissed = true;
	}
</script>

<div class="rt">
	<div class="line" data-tour="reading-progress">
		<div
			class="track"
			role="progressbar"
			aria-label="How much of this you have read"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={readNow ? 100 : percent}
			aria-valuetext={word}
		>
			<div class="fill" style:width="{readNow ? 100 : percent}%"></div>
		</div>
		<span class="word" class:done={readNow}>
			{#if readNow}<Icon name="check" size={16} />{/if}{word}
		</span>
	</div>
	{#if resume}
		<div class="pick">
			<span class="pick-t">You were part way through this.</span>
			<span class="pick-acts">
				<Button size="sm" icon="arrow-down" onclick={pickUp}>Pick up where you left off</Button>
				<Button size="sm" variant="quiet" onclick={() => (dismissed = true)}>
					Start at the top
				</Button>
			</span>
		</div>
	{/if}

	<div
		bind:this={body}
		use:readingTracker={{
			page,
			course,
			start: reading?.percent ?? 0,
			startBlock: reading?.atBlock ?? 0,
			onProgress: grow
		}}
	>
		{@render children()}
	</div>
</div>

<style>
	.rt {
		margin-block-start: var(--s-1);
	}
	/* Follows you down the body: a solid band so text scrolls under it cleanly. */
	.line {
		position: sticky;
		/* Under the top rail (from 1024px) and the guide's phone bar (--read-top), if any. */
		top: calc(var(--rail-top, 0px) + var(--read-top, 0px));
		z-index: 15;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding-block: var(--s-2);
		margin-block-end: var(--s-2);
		background: var(--bg);
	}
	.track {
		flex: 1;
		height: 6px;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: inset 0 0 0 1px var(--ln);
		overflow: hidden;
	}
	.fill {
		height: 100%;
		border-radius: inherit;
		background: var(--sky);
		transition: width var(--dur-3) var(--ease-out);
	}
	.word {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-sm);
		color: var(--ink2);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
		min-width: 8ch;
		justify-content: flex-end;
	}
	.word.done {
		color: var(--ink);
	}
	.pick {
		margin-block-end: var(--s-4);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	.pick-t {
		font-size: var(--t-sm);
	}
	.pick-acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			transition: none;
		}
	}
	@media print {
		.line,
		.pick {
			display: none;
		}
	}
</style>
