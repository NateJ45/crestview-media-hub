<script lang="ts">
	// The right rail, from 1024px (docs/DESIGN.md "The right rail"): help, alerts, to-dos and chat as
	// icons down the navy frame. Each opens a side panel over the page, so nobody leaves where they
	// are, and each is there only for someone who may use it (`railTools`, main-nav.ts). Alerts and
	// chat carry the counts the frame already has. To-dos and Chat are links to their full pages
	// underneath: a new tab, no script, or already being on that page all work as a link does.
	import { page } from '$app/state';
	import IconButton from '../ui/IconButton.svelte';
	import NoticeBell from '../notices/NoticeBell.svelte';
	import { contextMenu, linkMenu } from '../ui/context-menu.svelte.js';
	import { frameValue, railNow } from '#lib/frame-stream.svelte.js';
	import { framePanels } from '#lib/frame-panels.svelte.js';
	import { newsHref, placeOf, railTools } from '#lib/main-nav.js';
	import { preloadData } from '#lib/nav-pending.js';
	import { sem } from '#lib/semantics.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { badgeCount } from '#lib/top-rail.js';

	const roles = $derived(page.data.myRoles);
	const path = $derived(page.url.pathname);
	const tools = $derived(
		railTools(roles, { helpOn: !!page.data.tours, chatOn: page.data.chatOn === true })
	);
	const now = $derived(railNow(page.data));
	const unread = $derived(Number(frameValue<number>(page.data, 'chatUnread') ?? 0));
	const onTodos = $derived(path.startsWith('/my/todos'));
	const onChat = $derived(placeOf(roles, path) === 'chat');

	function open(e: MouseEvent, panel: 'todos' | 'chat', here: boolean) {
		if (here || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		framePanels.open = panel;
	}
</script>

<nav class="frail" aria-label="Tools" data-tour-chrome>
	{#each tools as t (t)}
		{#if t === 'help'}
			<span class="t" data-tour="rail-help">
				<IconButton
					icon="help"
					label="Help"
					aria-haspopup="dialog"
					aria-expanded={tourStore.helpOpen}
					onclick={() => (tourStore.helpOpen = true)}
				/>
			</span>
		{:else if t === 'alerts'}
			<span class="t" data-tour="bell">
				<NoticeBell
					numbered
					count={now?.forYou ?? 0}
					items={now?.notices ?? []}
					current={path.startsWith('/my/for-you')}
					pending={now?.pending ?? false}
				/>
			</span>
		{:else if t === 'todos'}
			<span class="t" use:contextMenu={() => linkMenu('To-dos', '/my/todos')}>
				<IconButton
					icon={sem('todos').icon}
					label="To-dos"
					href="/my/todos"
					aria-haspopup={onTodos ? undefined : 'dialog'}
					aria-current={onTodos ? 'page' : undefined}
					onclick={(e: MouseEvent) => open(e, 'todos', onTodos)}
				/>
			</span>
		{:else if t === 'chat'}
			<span class="t" data-tour="nav-chat" use:contextMenu={() => linkMenu('Chat', '/my/chat')}>
				<IconButton
					icon="chat"
					label={unread ? `Chat, ${unread} unread` : 'Chat'}
					href="/my/chat"
					aria-haspopup={onChat ? undefined : 'dialog'}
					aria-current={onChat ? 'page' : undefined}
					onclick={(e: MouseEvent) => open(e, 'chat', onChat)}
				/>
				{#if unread}<span class="num" aria-hidden="true">{badgeCount(unread)}</span>{/if}
			</span>
		{:else}
			<!-- Opening the news marks it read, so its data is never fetched ahead. -->
			<span
				class="t"
				data-tour="nav-chat"
				data-sveltekit-preload-data={preloadData(newsHref(roles) ?? '/my/news')}
			>
				<IconButton
					icon="mail"
					label="News"
					href={newsHref(roles) ?? '/my/news'}
					aria-current={onChat ? 'page' : undefined}
				/>
			</span>
		{/if}
	{/each}
</nav>

<style>
	.frail {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) 0;
		view-transition-name: frame-rail;
	}
	.t {
		position: relative;
		display: inline-flex;
	}
	.t :global(.ib) {
		width: var(--tap);
		height: var(--tap);
		color: var(--brand-band-ink2);
	}
	.t :global(.ib:hover),
	.t :global(.ib[aria-expanded='true']) {
		background: var(--brand-band-hover);
		color: var(--brand-band-ink);
	}
	.t :global(.ib[aria-current='page']) {
		background: var(--brand-band-on);
		color: var(--brand-band-ink);
	}
	.t :global(.ib:focus-visible) {
		outline-color: var(--brand-band-ink);
	}
	.num {
		position: absolute;
		top: calc(-1 * var(--s-h));
		right: calc(-1 * var(--s-1));
		min-width: var(--s-5);
		padding: 0 var(--s-1);
		border-radius: var(--r-pill);
		background: var(--brand-band-ink);
		box-shadow: 0 0 0 var(--ring-w-2) var(--brand-band);
		color: var(--brand-band);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--s-5);
		text-align: center;
		pointer-events: none;
	}
</style>
