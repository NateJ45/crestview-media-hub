<script lang="ts">
	// Every error, in the hub style. 403 is the coordinators-only page.
	import { page } from '$app/state';
	import AppShell from '#lib/components/AppShell.svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import { coordinatorList } from '#lib/content/involved.js';

	const words = $derived(
		page.status === 403
			? {
					title: 'For coordinators only',
					lede: 'This part of the Media hub is for the rota coordinators.',
					body: `If you think you should have it, ask ${coordinatorList()}.`
				}
			: page.status === 404
				? {
						title: 'Page not found',
						lede: 'That page is not here. It may have moved.',
						body: 'Try the hub home, or the menu.'
					}
				: {
						title: 'Something went wrong',
						lede: 'Sorry, the Media hub had a problem.',
						body: 'Please try again in a minute. If it keeps happening, tell Nathan.'
					}
	);
</script>

<svelte:head><title>{words.title} · Crestview Media Team</title></svelte:head>

<AppShell>
	<PageIntro title={words.title} lede={words.lede} />
	<div class="page-wrap">
		<div class="acct-grid">
			<section class="acct-card" aria-labelledby="what">
				<h2 id="what">What now</h2>
				<p>{words.body}</p>
				{#if page.status === 403}
					<a class="tap btn-main" href="/my">Back to your Sundays</a>
				{/if}
				<a class="tap btn-quiet" href="/">Back to the hub home</a>
			</section>
		</div>
	</div>
</AppShell>
