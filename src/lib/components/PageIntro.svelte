<script lang="ts">
	// The navy band that continues under the header on inner pages.
	let { title, lede }: { title: string; lede: string } = $props();
</script>

<section class="intro">
	<div class="inner">
		<h1>{title}</h1>
		<p>{lede}</p>
	</div>
</section>

<style>
	.intro {
		background: var(--band);
		color: #ffffff;
	}
	.inner {
		max-width: 640px;
		margin: 0 auto;
		padding: 26px 20px 28px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	h1 {
		font-family: var(--serif);
		font-size: 28px;
		line-height: 1.25;
		text-wrap: balance;
	}
	p {
		font-size: 18px;
		line-height: 1.45;
		color: #e4ebf6;
		max-width: 60ch;
	}
</style>
