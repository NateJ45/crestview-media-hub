<script lang="ts">
	// The navy band at the top of inner pages: under the header on phones, the
	// page's title bar on wide screens.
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
		max-width: var(--page-max);
		margin: 0 auto;
		padding: 26px var(--gutter) 28px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	h1 {
		font-family: var(--serif);
		font-size: clamp(28px, 2.4vw, 36px);
		line-height: 1.25;
		text-wrap: balance;
	}
	p {
		font-size: 18px;
		line-height: 1.45;
		color: #e4ebf6;
		max-width: 60ch;
	}
	@media (min-width: 1024px) {
		.inner {
			padding-top: 40px;
			padding-bottom: 36px;
		}
	}
</style>
