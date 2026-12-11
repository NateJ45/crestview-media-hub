<script lang="ts">
	// The team area frame. While a page is open it listens for rota changes and re-runs the
	// loads (depends('rota:data')), so an edit in the Sheet shows here in seconds.
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { xpRailStore } from '#lib/xp-rail.svelte.js';
	import AppShell from '#lib/components/AppShell.svelte';
	import { Skeleton } from '#lib/components/ui/index.js';
	import Moment from '#lib/components/game/Moment.svelte';
	import ThanksMoment from '#lib/components/thanks/ThanksMoment.svelte';
	import { isPreviewing } from '#lib/home/preview.js';
	import { LiveRota } from '#lib/live.svelte.js';
	import { setLiveSocket } from '#lib/live-run-client.svelte.js';
	import PresenceBeat from '#lib/components/chat/PresenceBeat.svelte';
	import ChatToaster from '#lib/components/chat/ChatToaster.svelte';
	import { frameValue } from '#lib/frame-stream.svelte.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// The address never changes while the app is open, so the first value is enough.
	// svelte-ignore state_referenced_locally
	const live = new LiveRota({ url: data.realtimeUrl });
	// Pages that follow a live run listen on the same socket.
	setLiveSocket(live);
	$effect(() => {
		live.version = data.version;
	});
	onMount(() => live.start());

	// The game layer's ring and moment arrive after the page (src/lib/xp-rail.svelte.ts): the
	// first answer on load, then again only when XP may have moved.
	onMount(() => void xpRailStore.refresh());
	afterNavigate(({ from, to, type }) => {
		if (type !== 'enter') xpRailStore.navigated(from?.url.pathname, to?.url.pathname);
	});
	const xpRail = $derived(xpRailStore.rail);
	// Streamed frame values (frame-stream.svelte.ts): nothing until they arrive.
	const newThanks = $derived(
		frameValue<typeof data.newThanks extends Promise<infer T> ? T : never>(data, 'newThanks') ?? []
	);
	const chatUnread = $derived(Number(frameValue<number>(data, 'chatUnread') ?? 0));

	// A level or badge you have not been shown yet appears once, anywhere but the pages used in
	// the booth on Sunday morning (they stay uncluttered; it shows on the next page you open).
	// A coordinator's previewed home shows no moments: marking them seen would be a write.
	const previewing = $derived(isPreviewing(page.url, page.data.myRoles ?? []));
	const booth = $derived(
		previewing ||
			page.url.pathname.startsWith('/my/this-sunday') ||
			page.url.pathname.startsWith('/my/checklist') ||
			// Saved for no signal: a moment would be frozen into the copy.
			page.url.pathname === '/my/next-sunday'
	);

	// Pages that read a lot show a Skeleton of their shape while they load (after 300ms, so a
	// quick load never flashes it). The same pattern as the coordinator area's layout.
	const SLOW = new Set(['/(team)/my/learn', '/(team)/my/learn/progress']);
	const slow = $derived(SLOW.has(navigating.to?.route.id ?? ''));
</script>

<!-- Signed-in pages never go in search results. -->
<svelte:head><meta name="robots" content="noindex" /></svelte:head>

<AppShell who={{ rota: data.rota, role: data.role, shared: data.shared }}>
	<Skeleton loading={slow} variant="dash" label="Loading the page">
		{@render children()}
	</Skeleton>
	{#if xpRail && !booth && (xpRail.moment.level || xpRail.moment.badges.length)}
		<Moment level={xpRail.moment.level} badges={xpRail.moment.badges} xp={xpRail.xp} />
	{:else if newThanks.length && !booth}
		<ThanksMoment thanks={newThanks} />
	{/if}
	<!-- Presence (docs/REFERENCE.md "Team chat"): a heartbeat while chat is open to this person. -->
	{#if data.chatOn && !previewing}<PresenceBeat /><ChatToaster unread={chatUnread} />{/if}
</AppShell>
