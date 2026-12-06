<script lang="ts">
	// What an empty room shows: the room's tile, "Welcome to <room>", who can read it, and a few
	// example openers as quiet rows. A row only puts its words in the field; nothing is sent
	// for the person.
	import Icon from '../Icon.svelte';
	import IconTile from '../ui/IconTile.svelte';
	import { rise } from '#lib/motion.js';

	let {
		label,
		direct = false,
		seenBy,
		prompts,
		sem = 'chat',
		onprompt
	}: {
		label: string;
		/** A direct message is a conversation with people, not a place to be welcomed to. */
		direct?: boolean;
		seenBy: string;
		prompts: string[];
		/** The room's tile (a semantics key, `roomSem`). */
		sem?: string;
		/** Put these words in the message field (the person still chooses to send). */
		onprompt?: (words: string) => void;
	} = $props();
</script>

<div class="welcome" in:rise>
	<IconTile {sem} size="lg" />
	<h2 class="lead">{direct ? `You and ${label}` : `Welcome to ${label}`}</h2>
	<p class="who"><Icon name="lock" size={12} /> <span>{seenBy}</span></p>
	{#if prompts.length && onprompt}
		<div class="start">
			<p class="try" id="welcome-try">Start with one of these</p>
			<ul class="ideas" aria-labelledby="welcome-try">
				{#each prompts as p, i (p)}
					<li in:rise={{ delay: 60 * (i + 1) }}>
						<button type="button" class="idea" onclick={() => onprompt(p)}>
							<span>{p}</span>
							<Icon name="arrow-right" size={14} />
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.welcome {
		display: grid;
		justify-items: center;
		gap: var(--s-2);
		margin: auto;
		width: min(100%, 26rem);
		padding: var(--s-8) var(--s-2);
		text-align: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.lead {
		margin: var(--s-2) 0 0;
		color: var(--ink);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin: 0;
	}
	.start {
		width: 100%;
		margin-top: var(--s-4);
		text-align: start;
	}
	.try {
		margin: 0 0 var(--s-2);
		padding-inline: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.ideas {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.idea {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--input-h);
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		text-align: start;
		cursor: pointer;
		transition:
			box-shadow var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.idea :global(svg) {
		flex: none;
		color: var(--ink2);
		transition: transform var(--dur-1) var(--ease-out);
	}
	.idea:hover {
		box-shadow: var(--ring-firm), var(--e-1);
	}
	.idea:hover :global(svg) {
		color: var(--acc);
		transform: translateX(var(--s-h));
	}
	.idea:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the row */
	}
	@media (pointer: coarse) {
		.idea {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.idea,
		.idea :global(svg) {
			transition: none;
		}
		.idea:hover :global(svg) {
			transform: none;
		}
	}
</style>
