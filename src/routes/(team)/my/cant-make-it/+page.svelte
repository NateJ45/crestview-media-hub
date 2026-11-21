<script lang="ts">
	// The same form as the sheet on My Sundays, as a page: where it posts, and what a phone
	// without scripts (or a shared link) sees.
	import CantMakeItForm from '../CantMakeItForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Can't make it · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<div class="t-grid">
		<section class="t-card pad" aria-labelledby="cmi-page-h">
			{#if data.card && (data.card.jobs.length || form)}
				<CantMakeItForm
					card={data.card}
					coordinators={data.coordinators}
					result={form}
					headingId="cmi-page-h"
					headingLevel={1}
				/>
			{:else}
				<h1 id="cmi-page-h" class="h">Nothing to swap</h1>
				<p class="p">
					{data.card
						? "You're not on a job that day any more, so there is nothing to tell the coordinators."
						: 'That Sunday is not on the rota, or it has already happened.'}
				</p>
				<a class="tap btn-sec" href="/my">Back to My Sundays</a>
			{/if}
		</section>
		<aside class="t-card pad" aria-labelledby="cmi-how">
			<h2 id="cmi-how" class="h2">What happens next</h2>
			<ol class="how">
				<li>Your job that day is marked as needed, and you are marked away.</li>
				<li>The coordinators get an email with who could cover.</li>
				<li>When someone takes it, the rota and this app show the change.</li>
			</ol>
		</aside>
	</div>
</div>

<style>
	.pad {
		padding: 24px 20px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	@media (min-width: 1024px) {
		.pad {
			padding: 32px;
		}
	}
	.h {
		font-family: var(--serif);
		font-size: 26px;
	}
	.h2 {
		font-family: var(--serif);
		font-size: 22px;
	}
	.p {
		font-size: 18px;
		color: var(--ink2);
	}
	.how {
		margin: 0;
		padding-left: 1.3em;
		display: flex;
		flex-direction: column;
		gap: 10px;
		color: var(--ink2);
	}
</style>
