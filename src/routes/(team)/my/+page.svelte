<script lang="ts">
	import PageIntro from '#lib/components/PageIntro.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const roleWords = { volunteer: 'Media Team', coordinator: 'Coordinator', admin: 'Admin' };
</script>

<svelte:head><title>Your Sundays · Crestview Media Team</title></svelte:head>

<PageIntro title="Hello, {data.rota}" lede="Your Sundays, your checklist and swaps will be here." />

<div class="page-wrap">
	<div class="acct-grid">
		<section class="acct-card" aria-labelledby="soon">
			<h2 id="soon">Coming next</h2>
			<p>
				This is where your Sundays, your get-ready checklist and "can't make it" will live. Until
				then, your weekly email and the rota Sheet have everything you need.
			</p>
			{#if data.role !== 'volunteer'}
				<a class="tap btn-main" href="/admin">Open the coordinator area</a>
			{/if}
		</section>
		<aside class="acct-card" aria-labelledby="you">
			<h2 id="you">Signed in</h2>
			<p>{data.rota} · {roleWords[data.role]}</p>
			<form method="POST" action="/sign-out">
				<button class="tap btn-quiet" type="submit">Sign out</button>
			</form>
		</aside>
	</div>
</div>
