<script lang="ts">
	// The team area frame. While a page is open it listens for rota changes and re-runs the
	// loads (depends('rota:data')), so an edit in the Sheet shows here in seconds.
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { momentPlace } from '#lib/moment-place.js';
	import { xpRailStore } from '#lib/xp-rail.svelte.js';
	import AppShell from '#lib/components/AppShell.svelte';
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

	// Levels and badges live in the Academy only (docs/DESIGN.md "Game layer"): the frame asks for
	// an unseen one on arriving at an Academy page (src/lib/xp-rail.svelte.ts), never elsewhere, and
	// not on the home or Progress, which show it in the page (`momentPlace`).
	const overPage = (path: string) => momentPlace(path) === 'over';
	onMount(() => {
		if (overPage(page.url.pathname)) void xpRailStore.refresh();
	});
	afterNavigate(({ to, type }) => {
		if (type !== 'enter' && to && overPage(to.url.pathname)) void xpRailStore.refresh();
	});
	const xpRail = $derived(xpRailStore.rail);
	// Streamed frame values (frame-stream.svelte.ts): nothing until they arrive.
	const chatUnread = $derived(Number(frameValue<number>(data, 'chatUnread') ?? 0));
	const chatMentions = $derived(Number(frameValue<number>(data, 'chatMentions') ?? 0));

	// A coordinator's previewed home shows no moments: marking them seen would be a write.
	const previewing = $derived(isPreviewing(page.url, page.data.myRoles ?? []));
	const moment = $derived(overPage(page.url.pathname) && !previewing ? xpRail : null);
</script>

<!-- Signed-in pages never go in search results. -->
<svelte:head><meta name="robots" content="noindex" /></svelte:head>

<AppShell who={{ rota: data.rota, role: data.role, shared: data.shared }}>
	{@render children()}
	{#if moment && (moment.moment.level || moment.moment.badges.length)}
		<!-- Loaded when there is one to show, so no other page carries it. -->
		{#await import('#lib/components/game/Moment.svelte') then { default: Moment }}
			<Moment level={moment.moment.level} badges={moment.moment.badges} xp={moment.xp} />
		{:catch}
			<!-- It did not load: it stays new, and shows next time. -->
		{/await}
	{/if}
	<!-- Presence (docs/REFERENCE.md "Team chat"): a heartbeat while chat is open to this person. -->
	{#if data.chatOn && !previewing}<PresenceBeat /><ChatToaster
			unread={chatUnread}
			mentions={chatMentions}
		/>{/if}
</AppShell>
