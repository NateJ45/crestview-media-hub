<script lang="ts">
	// What an empty room shows: a chat badge, "Welcome to <room>", who can read it, and a few
	// example openers as quiet chips. A chip only puts its words in the field; nothing is sent
	// for the person.
	import Icon from '../Icon.svelte';

	let {
		label,
		seenBy,
		prompts,
		onprompt
	}: {
		label: string;
		seenBy: string;
		prompts: string[];
		/** Put these words in the message field (the person still chooses to send). */
		onprompt?: (words: string) => void;
	} = $props();
</script>

<div class="welcome">
	<span class="badge" aria-hidden="true"><Icon name="chat" size={22} /></span>
	<h2 class="lead">Welcome to {label}</h2>
	<p>{seenBy}</p>
	{#if prompts.length && onprompt}
		<ul class="ideas" aria-label="Ways to start">
			{#each prompts as p (p)}
				<li><button type="button" class="idea" onclick={() => onprompt(p)}>{p}</button></li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.welcome {
		margin: auto;
		max-width: 24rem;
		padding: var(--s-6) var(--s-2);
		text-align: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.welcome p {
		margin: 0;
	}
	.badge {
		display: inline-grid;
		place-items: center;
		width: var(--s-10);
		height: var(--s-10);
		margin-bottom: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
	}
	.lead {
		margin: 0 0 var(--s-1);
		color: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.ideas {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--s-2);
		margin: var(--s-4) 0 0;
		padding: 0;
		list-style: none;
	}
	.idea {
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
		transition: box-shadow var(--dur-1) var(--ease-out);
	}
	.idea:hover {
		box-shadow: var(--ring-firm);
	}
	.idea:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the chip */
	}
	@media (pointer: coarse) {
		.idea {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.idea {
			transition: none;
		}
	}
</style>
