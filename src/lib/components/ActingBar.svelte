<script lang="ts">
	// "You're looking at Sam's hub": a guardian is looking at a linked child's hub (docs/GUARDIANS-PLAN.md,
	// docs/DESIGN.md "Looking at a child's hub"). Under the top rail on every signed-in page, never
	// hidden, never closable; neutral, no new colour. "Back to my hub" is a plain POST; a guardian
	// with no hub of their own has nothing to go back to and the bar only names the child.
	import Icon from './Icon.svelte';

	let {
		child,
		guardianOnly = false
	}: {
		/** The child's rota name. */
		child: string;
		guardianOnly?: boolean;
	} = $props();
	const first = $derived(child.trim().split(/\s+/)[0] || child);
</script>

<div class="acting" role="note" aria-label="Looking at a child's hub">
	<span class="ic" aria-hidden="true"><Icon name="user" size={22} /></span>
	<p class="words">You're looking at <b>{first}'s</b> hub.</p>
	{#if !guardianOnly}
		<form method="POST" action="/my/acting" class="out">
			<input type="hidden" name="child" value="" />
			<button class="btn" type="submit">Back to my hub</button>
		</form>
	{/if}
</div>

<style>
	.acting {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
		margin: var(--gutter) var(--gutter) 0;
		padding: var(--s-3) var(--s-3) var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink);
	}
	.ic {
		display: grid;
		place-items: center;
		color: var(--ink2);
	}
	.words {
		flex: 1 1 12rem;
		min-width: 0;
		line-height: var(--lh-body);
	}
	.btn {
		min-height: 44px;
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-acc);
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-bold);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.btn:active {
		transform: scale(0.97);
	}
	.btn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.btn:hover {
			background: var(--accbg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.btn:active {
			transform: none;
		}
	}
</style>
