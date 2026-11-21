<script lang="ts">
	// Every error, in the hub style. 403 is the coordinators-only page.
	import { page } from '$app/state';
	import AppShell from '#lib/components/AppShell.svelte';
	import { Button, Card, PageHeader } from '#lib/components/ui/index.js';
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
	<div class="page-wrap">
		<PageHeader title={words.title} lede={words.lede} />
		<div class="grid-main">
			<Card pad="lg" label="What now">
				<h2 class="card-h">What now</h2>
				<p class="help">{words.body}</p>
				<div class="acts">
					{#if page.status === 403}
						<Button href="/my" size="lg" full>Back to your Sundays</Button>
						<Button href="/" variant="secondary" size="lg" full>Back to the hub home</Button>
					{:else}
						<Button href="/" size="lg" full>Back to the hub home</Button>
					{/if}
				</div>
			</Card>
		</div>
	</div>
</AppShell>

<style>
	.card-h {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-lg);
	}
	.help {
		line-height: 1.5;
		color: var(--ink2);
	}
	.acts {
		display: grid;
		gap: var(--s-3);
		margin-top: var(--s-2);
	}
	@media (min-width: 640px) {
		.acts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
