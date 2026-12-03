<script lang="ts">
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import JoinFormLink from '#lib/components/public/JoinFormLink.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import { tryReceipt } from '#lib/components/site/helpers.js';

	const who = $derived(coordinatorList(page.data.coordinators));
	// What was asked for, from the address the form sent us to (checked again here; with
	// neither, or anything made up, no receipt is drawn).
	const receipt = $derived(
		tryReceipt(page.url.searchParams.get('job'), page.url.searchParams.get('sunday'))
	);
</script>

<Seo title="Thank you" noindex />

<div class="page-wrap">
	<section class="done" aria-labelledby="thanks-h">
		<span class="tick" aria-hidden="true"><Icon name="check" size={36} stroke={2.6} /></span>
		<h1 id="thanks-h">Thank you, we've got it</h1>
		{#if receipt}
			<dl class="receipt">
				{#each receipt as row (row.label)}
					<div>
						<dt>{row.label}</dt>
						<dd>{row.value}</dd>
					</div>
				{/each}
			</dl>
		{/if}
		<p class="lede">
			{who} will get in touch to find a Sunday that suits you. If Sunday comes first, find one of them
			after any service and say hello.
		</p>
		<div class="act">
			<Button href="/#jobs" size="lg" iconEnd="arrow-right">Meet the jobs</Button>
			<Button href="/learn" variant="secondary" size="lg">Watch a short video first</Button>
		</div>
	</section>
	<JoinFormLink />
</div>

<style>
	.done {
		display: grid;
		gap: var(--s-5);
		justify-items: start;
		max-width: 44rem;
		padding: var(--s-8) 0;
	}
	.tick {
		display: grid;
		place-items: center;
		width: 72px;
		height: 72px;
		border-radius: var(--r-pill);
		background: var(--okbg);
		color: var(--ok);
		animation: pop var(--dur-3) var(--ease-spring) both;
	}
	h1 {
		font-family: var(--serif);
		font-weight: var(--w-semi);
		font-size: var(--t-display);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
	}
	.receipt {
		justify-self: stretch;
		display: grid;
		max-width: 26rem;
		margin: 0;
		border-top: 1px solid var(--pub-rule);
	}
	.receipt div {
		display: flex;
		justify-content: space-between;
		gap: var(--s-4);
		padding-block: var(--s-3);
		border-bottom: 1px solid var(--pub-rule);
	}
	.receipt dt {
		color: var(--ink2);
	}
	.receipt dd {
		margin: 0;
		font-weight: var(--w-semi);
		text-align: right;
		overflow-wrap: anywhere;
	}
	.lede {
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin-top: var(--s-2);
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@media (min-width: 1024px) {
		.done {
			padding: var(--s-12) 0;
		}
	}
</style>
