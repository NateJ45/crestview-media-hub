<script lang="ts">
	// The team area on a shared computer ("This is a shared computer" at sign-in): a calm strip
	// at the top of every signed-in page with Sign out always in reach. Works without scripts.
	import Icon from './Icon.svelte';
</script>

<div class="shared" role="note" aria-label="Shared computer">
	<span class="ic" aria-hidden="true"><Icon name="info" size={22} /></span>
	<p class="words">
		<b>Shared computer.</b> You'll be signed out when you close the browser. Please sign out when you're
		done.
	</p>
	<form method="POST" action="/sign-out" class="out">
		<button class="tap btn" type="submit">Sign out</button>
	</form>
</div>

<style>
	.shared {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
		margin: var(--gutter) var(--gutter) 0;
		padding: var(--s-3) var(--s-3) var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--skybg);
		box-shadow: inset 0 0 0 1px var(--ln);
		color: var(--ink);
	}
	.ic {
		display: grid;
		place-items: center;
		color: var(--sky);
	}
	.words {
		flex: 1 1 16rem;
		min-width: 0;
		line-height: 1.45;
	}
	.btn {
		min-height: 44px;
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: inset 0 0 0 2px var(--acc);
		color: var(--acc);
		font: inherit;
		font-weight: 700;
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
