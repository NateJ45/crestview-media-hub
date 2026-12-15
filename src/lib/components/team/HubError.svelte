<script lang="ts">
	// The body of (team)/+error.svelte. An error inside the team area stays inside the hub: the sidebar, the top rail and the
	// phone tab bar are the (team) layout's, so a missing page never drops a signed-in
	// volunteer onto the public site's shell. The public look is the root +error.svelte (used
	// for visitors and for errors outside the team area). docs/DESIGN.md "Error pages".
	import { page } from '$app/state';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { Button, Card, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { coordinatorList } from '#lib/content/involved.js';

	/** `admin`: drawn inside the leaders' frame (the layout brings the page width). */
	let { admin = false }: { admin?: boolean } = $props();

	// The person's real home (hub-home.ts): My Sundays on the rota, their own page off it, never a
	// page that would bounce them (flow audit 2026-12-11, Worship 11).
	const home = $derived((page.data.hubHome as string | null | undefined) ?? '/my');
	const onRota = $derived(home === '/my');
	const likely = $derived(
		onRota
			? [
					{ title: 'My Sundays', meta: 'Your jobs and checklist', href: '/my' },
					{ title: 'This Sunday', meta: "Who's on and the order", href: '/my/schedule/next' },
					{ title: 'Guides', meta: 'How to do each job', href: '/wiki' }
				]
			: [
					{ title: 'Your page', meta: 'Where you land when you sign in', href: home },
					{ title: 'Guides', meta: 'How to do each job', href: '/wiki' }
				]
	);

	const words = $derived(
		page.status === 403
			? page.error?.adminOnly
				? {
						title: "For the hub's admins",
						lede: "This part of the hub is for the hub's admins.",
						body: `If you think you should have it, ask ${coordinatorList(page.data.coordinators)}.`
					}
				: {
						title: admin ? 'Not open to you' : 'For leaders only',
						lede: admin
							? 'This part of the hub is not open to your role.'
							: 'This part of the hub is for the rota leaders.',
						body: `If you think you should have it, ask ${coordinatorList(page.data.coordinators)}.`
					}
			: page.status === 404
				? {
						title: 'Page not found',
						lede: 'That page is not here. It may have moved, or it is not switched on yet.',
						body: 'Search the hub, or try one of these.'
					}
				: {
						title: 'Something went wrong',
						lede: 'Sorry, the hub had a problem.',
						body: 'Please try again in a minute. If it keeps happening, tell Nathan.'
					}
	);
</script>

<svelte:head><title>{words.title} · Crestview Media &amp; Worship</title></svelte:head>

<div class={admin ? '' : 'page-wrap page-col'}>
	<PageHeader title={words.title} lede={words.lede} sem={null} />
	<div class="grid-main">
		<Card pad="lg" label="What now">
			<p class="help">{words.body}</p>
			<div class="acts">
				{#if page.status === 404}
					<Button icon="search" size="lg" full onclick={() => openSearch()}>Search the hub</Button>
				{/if}
				<Button href={home} variant={page.status === 404 ? 'secondary' : 'primary'} size="lg" full>
					{!onRota ? 'Back to your page' : admin ? 'Back to your Sundays' : 'Back to My Sundays'}
				</Button>
				{#if admin}<Button href="/" variant="secondary" size="lg" full>Back to home</Button>{/if}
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

<style>
	.help {
		margin: 0;
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.acts {
		display: grid;
		gap: var(--s-3);
		margin-top: var(--s-3);
	}
	@media (min-width: 640px) {
		.acts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
