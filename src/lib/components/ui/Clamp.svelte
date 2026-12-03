<script lang="ts">
	// Long words cut to a few LINES with "Read more" (DESIGN.md "Phone kit", "Clamped words").
	// The clamp counts lines (`-webkit-line-clamp`), never pixels, so Large text and a narrow
	// phone cut at the same place. `lines` is the phone count; `wideLines` applies from 1024px
	// (a short update is then whole). The button shows only when the words really overflow, and
	// expands in place (`aria-expanded`, then "Show less"). Children are drawn as given, so the
	// caller keeps its safe rendering (parsed body or plain text, never `{@html}`).
	import { onMount, type Snippet } from 'svelte';
	import Button from './Button.svelte';

	let {
		lines = 4,
		wideLines,
		children
	}: {
		lines?: number;
		wideLines?: number;
		children: Snippet;
	} = $props();

	const uid = $props.id();
	let box = $state<HTMLDivElement>();
	let open = $state(false);
	// Latched: the words overflowed their clamp once, so "Show less" stays after it opens.
	let long = $state(false);

	onMount(() => {
		if (!box) return;
		const measure = () => {
			if (open || !box) return;
			if (box.scrollHeight > box.clientHeight + 1) long = true;
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(box);
		return () => ro.disconnect();
	});
</script>

<div class="clamp">
	<div
		class="body"
		class:open
		id="clamp-{uid}"
		bind:this={box}
		style:--clamp={lines}
		style:--clamp-wide={wideLines ?? lines}
	>
		{@render children()}
	</div>
	{#if long}
		<div class="more">
			<Button
				variant="quiet"
				size="sm"
				aria-expanded={open}
				aria-controls="clamp-{uid}"
				onclick={() => (open = !open)}
			>
				{open ? 'Show less' : 'Read more'}
			</Button>
		</div>
	{/if}
</div>

<style>
	.clamp {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.body {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: var(--clamp);
		line-clamp: var(--clamp);
		overflow: hidden;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.body.open {
		display: block;
		overflow: visible;
	}
	@media (min-width: 1024px) {
		.body {
			-webkit-line-clamp: var(--clamp-wide);
			line-clamp: var(--clamp-wide);
		}
	}
	.more {
		justify-self: start;
	}
</style>
