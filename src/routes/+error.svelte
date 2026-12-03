<script lang="ts">
	// Every error, in the hub style. 403 is the coordinators-only page. A 404 offers the
	// three likeliest places (and search, for someone signed in) rather than a dead end.
	import { page } from '$app/state';
	import PublicShell from '#lib/components/site/PublicShell.svelte';
	import WikiSearch from '#lib/components/wiki/WikiSearch.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { Button, Card, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { coordinatorList } from '#lib/content/involved.js';

	const signedIn = $derived(Boolean(page.data.signedIn));
	const likely = $derived(
		signedIn
			? [
					{ title: 'This Sunday', meta: "Who's on and the order", href: '/my/this-sunday' },
					{ title: 'My Sundays', meta: 'Your jobs and checklist', href: '/my' },
					{ title: 'Guides', meta: 'How to do each job', href: '/wiki' }
				]
			: [
					{ title: 'The jobs', meta: 'Sound, slides, camera and stream', href: '/#jobs' },
					{ title: 'A Sunday', meta: 'What a Sunday is like', href: '/#sunday' },
					{ title: 'Team sign in', meta: 'For people on the rota', href: '/sign-in' }
				]
	);

	const words = $derived(
		page.status === 403
			? {
					title: 'For leaders only',
					lede: 'This part of the Media hub is for the rota leaders.',
					body: `If you think you should have it, ask ${coordinatorList(page.data.coordinators)}.`
				}
			: page.status === 404
				? {
						title: 'Page not found',
						lede: 'That page is not here. It may have moved.',
						body: signedIn
							? 'Search the hub, or try one of these.'
							: 'Try one of these, or the hub home.'
					}
				: {
						title: 'Something went wrong',
						lede: 'Sorry, the Media hub had a problem.',
						body: 'Please try again in a minute. If it keeps happening, tell Nathan.'
					}
	);
</script>

<svelte:head><title>{words.title} · Crestview Media Team</title></svelte:head>

<PublicShell>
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
					{:else if page.status === 404 && signedIn}
						<Button icon="search" size="lg" full onclick={() => openSearch()}>
							Search the hub
						</Button>
						<Button href="/" variant="secondary" size="lg" full>Back to the hub home</Button>
					{:else}
						<Button href="/" size="lg" full>Back to the hub home</Button>
					{/if}
				</div>
			</Card>
			{#if page.status === 404}
				<Card title="Likely places" pad="flush">
					<ul class="ui-list">
						{#each likely as l (l.href)}
							<ListRow title={l.title} meta={l.meta} href={l.href} />
						{/each}
					</ul>
				</Card>
			{/if}
		</div>
	</div>
</PublicShell>
<!-- The public shell has no palette; signed-in people get it here so Search works. -->
{#if page.status === 404 && signedIn}<WikiSearch />{/if}

<style>
	.card-h {
		font-family: var(--serif);
		font-weight: var(--w-semi);
		font-size: var(--t-lg);
	}
	.help {
		line-height: var(--lh-body);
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
