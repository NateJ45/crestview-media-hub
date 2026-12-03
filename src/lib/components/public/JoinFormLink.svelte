<script lang="ts">
	// Step two of signing up: the church's own "Join the team" Google Form, which adds the
	// person to the rota. The hub only links to it (new tab) and never posts to it.
	import Button from '#lib/components/ui/Button.svelte';
	import { page } from '$app/state';

	let { variant = 'secondary' }: { variant?: 'primary' | 'secondary' } = $props();
</script>

<aside class="ready" aria-labelledby="ready-h">
	<div class="words">
		<h2 id="ready-h">Ready to join the rota?</h2>
		<p>
			Already know you are in? Fill in the join form. It takes about 3 minutes and adds you to the
			rota.
		</p>
	</div>
	<Button href={page.data.settings.joinFormUrl} {variant} iconEnd="arrow-right">
		Fill in the join form
	</Button>
</aside>

<style>
	.ready {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4) var(--s-6);
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.words {
		display: grid;
		gap: var(--s-1);
		flex: 1 1 18rem;
		min-width: 0;
	}
	h2 {
		font-size: var(--t-md);
		line-height: var(--lh-head);
	}
	p {
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	@media (min-width: 1024px) {
		.ready {
			padding: var(--s-5) var(--s-6);
		}
	}
</style>
