<script lang="ts">
	// Reading progress around a guide's or lesson's body (docs/REFERENCE.md "Reading progress", DESIGN.md
	// "Reading progress"): a slim line with the percent and a word under the header that stays
	// at the top of the window while you read (sticky inside this wrapper, so it leaves when the
	// body ends; --read-top clears a sticky bar above it), "Pick up where you left off" for a
	// returning reader, and the tracker that saves the furthest point and the place. The prompt
	// is inline, never an overlay. Own numbers only; "Not started" is calm.
	// `placement="bar"` (guides, wave 2.8): a bar above the page shows the percent and the word
	// instead (`onread` hands them over), so under 1280px this draws no line of its own and
	// there is one sticky band, not two. The default, `line`, is unchanged (lessons).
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
		placement = 'line',
		onread,
		children
	}: {
		page: string;
		course?: string | null;
		/** What is stored for this reader, or null the first time. */
		reading: Reading | null;
		/** `bar`: another bar shows the progress under 1280px (see `onread`). */
		placement?: 'line' | 'bar';
		/** The percent and word as they change, and null when this goes away. */
		onread?: (r: { percent: number; word: string; done: boolean } | null) => void;
		children: Snippet;
	} = $props();

	let body = $state<HTMLElement>();
	// How far this visit has got; what shows is never below what is stored (so the first
	// render, on the server too, already has the reader's percent).
	let live = $state(0);
	let dismissed = $state(false);

	// A new page (prev / next in place): this visit starts again. By its id, so the same page read
	// again after a save is not a new one.
	const id = $derived(page);
	$effect(() => {
		void id;
		live = 0;
		dismissed = false;
	});

	const percent = $derived(Math.max(reading?.percent ?? 0, live));
	const readNow = $derived(isRead(reading) || percent >= READ_AT_PERCENT);
	const resume = $derived(!dismissed && offerResume(reading) && !readNow);
	const word = $derived(readNow ? 'Read' : readWord({ percent, readAt: null }));

	$effect(() => {
		onread?.({ percent: readNow ? 100 : percent, word, done: readNow });
	});
	$effect(() => () => onread?.(null));

	/** Only ever further: "Mark as read" is not undone by what the tracker has seen so far. */
	function grow(p: number) {
		live = Math.max(live, p);
	}

	/** "Mark as read" on the page: kept now, without reading to the end. False when it did not save. */
	export async function markRead(): Promise<boolean> {
		const was = live;
		live = 100;
		try {
			const res = await fetch('/my/learn/reading', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ page, course, percent: 100, block: reading?.atBlock ?? 0 })
			});
			if (res.ok) return true;
		} catch {
			// Offline: said by the page, and the line goes back.
		}
		live = was;
		return false;
	}

	function pickUp() {
		if (body && reading) goToBlock(body, reading.atBlock, prefersReducedMotion());
		dismissed = true;
	}
</script>

<div class="rt">
	<div class="line" class:in-bar={placement === 'bar'} data-tour="reading-progress">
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
		z-index: var(--z-sticky);
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding-block: var(--s-2);
		margin-block-end: var(--s-2);
		background: var(--bg);
	}
	/* A guide's phone bar carries the progress instead (wiki/+layout.svelte). */
	@media (max-width: 1279.98px) {
		.line.in-bar {
			display: none;
		}
	}
	.track {
		flex: 1;
		height: 6px;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring);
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
		border-radius: var(--r-sm);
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
