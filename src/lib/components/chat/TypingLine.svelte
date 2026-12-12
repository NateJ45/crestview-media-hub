<script lang="ts">
	// "Sam is typing", "Sam and Pat are typing", "Several people are typing" (four or more): one
	// quiet line under the message list, always as tall as one line so nothing shifts when it comes
	// and goes. First names only, from the hub's own answer (never the socket); words, no
	// animation, so reduced motion needs nothing. The words are spoken politely, once.
	import { typingWords } from '#lib/chat-typing.js';

	let { names }: { names: string[] } = $props();
	const words = $derived(typingWords(names));
</script>

<p class="typing" role="status" aria-live="polite" aria-atomic="true">
	{#if words}<span class="words">{words}…</span>{/if}
</p>

<style>
	.typing {
		min-height: var(--s-5);
		margin: 0;
		padding: 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--s-5);
	}
	.words {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
