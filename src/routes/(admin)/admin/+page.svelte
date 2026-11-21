<script lang="ts">
	import PageIntro from '#lib/components/PageIntro.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Coordinators · Crestview Media Team</title></svelte:head>

<PageIntro title="Coordinators" lede="Open slots, the schedule and the Roster, in one place." />

<div class="page-wrap">
	<div class="acct-grid">
		<section class="acct-card" aria-labelledby="soon">
			<h2 id="soon">Coming next</h2>
			<p>
				The schedule editor, open slots for the next eight weeks, the Roster and training will be
				here. For now, use the rota Sheet.
			</p>
		</section>
		<aside class="acct-card" aria-labelledby="you">
			<h2 id="you">Signed in</h2>
			<p>{data.rota}</p>
			<a class="tap btn-quiet" href="/my">Back to your Sundays</a>
		</aside>
	</div>
</div>
