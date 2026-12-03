<script lang="ts">
	// Placeholder body for pages designed on the canvas but not built yet.
	let { children }: { children: import('svelte').Snippet } = $props();
</script>

<div class="page-wrap">
	<div class="card">
		{@render children()}
		<a href="/" class="tap back">Back to the hub home</a>
	</div>
</div>

<style>
	.card {
		max-width: 720px;
		background: var(--sf);
		border-radius: var(--r-xl);
		box-shadow: var(--shadow);
		padding: var(--s-5);
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		line-height: var(--lh-body);
	}
	.back {
		min-height: 54px;
		border-radius: var(--r-pill);
		background: var(--btn);
		color: var(--btnink);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		display: flex;
		align-items: center;
		justify-content: center;
		text-decoration: none;
	}
</style>
