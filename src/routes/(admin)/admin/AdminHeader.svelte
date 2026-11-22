<script lang="ts">
	// The top of every coordinator page: the page's title and lede from nav.ts, the live
	// state of the rota copy as a badge, and the page's own meta and actions.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { Badge, PageHeader } from '#lib/components/ui/index.js';
	import type { LiveStatus } from '#lib/live.svelte.js';
	import { currentAdminPage } from './nav.js';
	import { adminLive } from './live-context.js';
	import { fmtStamp } from './format.js';
	import AdminNav from './AdminNav.svelte';

	let {
		syncedAt = '',
		title,
		lede,
		meta: metaExtra,
		actions
	}: {
		syncedAt?: string;
		/** Overrides the title from nav.ts on screen (the overview's greeting). */
		title?: string;
		lede?: string;
		meta?: Snippet;
		actions?: Snippet;
	} = $props();

	const live = adminLive();
	// The layout load carries when the rota copy was last updated.
	const synced = $derived(syncedAt || String(page.data.syncedAt ?? ''));
	const current = $derived(currentAdminPage(page.url.pathname));
	const status = $derived<LiveStatus>(live?.status ?? 'idle');
	const words: Record<LiveStatus, string> = {
		idle: 'Connecting',
		connecting: 'Connecting',
		// Not "Live": red Live means a service on air (StatusLamp). This is the connection.
		live: 'Up to date',
		offline: 'Offline, trying again'
	};
	const tone = $derived(status === 'live' ? 'ok' : status === 'offline' ? 'warn' : 'neutral');
</script>

<svelte:head>
	<title
		>{current.href === '/admin' ? current.title : `${current.title} · Coordinators`} · Crestview Media
		Team</title
	>
</svelte:head>

<PageHeader title={title ?? current.title} lede={lede ?? current.lede} {actions}>
	{#snippet meta()}
		<span role="status" class="adm-live" title="Changes in the Sheet show up here at once">
			<Badge {tone} dot>{words[status]}</Badge>
		</span>
		{#if synced}<span class="adm-meta">Rota copy from {fmtStamp(synced)}</span>{/if}
		{@render metaExtra?.()}
	{/snippet}
</PageHeader>
<AdminNav />
