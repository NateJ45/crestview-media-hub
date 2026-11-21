<script lang="ts">
	// Placeholder body for pages designed on the canvas but not built yet.
	let { children }: { children: import('svelte').Snippet } = $props();
</script>

<div class="main">
	<div class="card">
		{@render children()}
		<a href="/" class="tap back">Back to the hub home</a>
	</div>
</div>

<style>
	.main {
		max-width: 640px;
		margin: 0 auto;
		padding: 20px 14px 28px;
	}
	.card {
		background: var(--sf);
		border-radius: 18px;
		box-shadow: var(--shadow);
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		line-height: 1.5;
	}
	.back {
		min-height: 54px;
		border-radius: 999px;
		background: var(--btn);
		color: var(--btnink);
		font-size: 17px;
		font-weight: 700;
		display: flex;
		align-items: center;
		justify-content: center;
		text-decoration: none;
	}
</style>
