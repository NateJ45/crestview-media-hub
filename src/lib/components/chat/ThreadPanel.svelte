<script lang="ts">
	// One thread beside its room: the root message, then its replies, with its own field that posts
	// with `replyTo`. From 1024px it is a right column inside the room view; below that the same
	// content is a Sheet from the right. It follows its room (a reload there reloads this) and tells
	// the room when it changed (a reply was sent), so the "N replies" link stays true.
	import { onDestroy, onMount, untrack } from 'svelte';
	import { Feed } from '#lib/chat-client.svelte.js';
	import IconButton from '../ui/IconButton.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Composer from './Composer.svelte';
	import MessageList from './MessageList.svelte';

	let {
		room,
		rootId,
		me,
		roomLoads,
		onclose,
		onchange
	}: {
		room: string;
		rootId: number;
		me: string;
		/** The room's load counter: every change reloads the thread too. */
		roomLoads: number;
		onclose: () => void;
		onchange: () => void;
	} = $props();

	// The panel is keyed on the root by its parent, so these never need to follow a changed prop.
	// svelte-ignore state_referenced_locally
	const feed = new Feed(room, me, rootId);
	let wide = $state(false);
	let open = $state(true);
	let composer = $state<ReturnType<typeof Composer>>();
	// svelte-ignore state_referenced_locally
	let seen = roomLoads;

	onMount(() => {
		const mql = matchMedia('(min-width: 1024px)');
		wide = mql.matches;
		const on = () => (wide = mql.matches);
		mql.addEventListener('change', on);
		feed.start(undefined, false);
		return () => mql.removeEventListener('change', on);
	});
	onDestroy(() => feed.stop());

	$effect(() => {
		if (roomLoads === seen) return;
		seen = roomLoads;
		untrack(() => void feed.load());
	});

	$effect(() => {
		if (!open) untrack(onclose);
	});

	const names = $derived(
		[
			...new Set(
				feed.messages.flatMap((m) => [m.who, ...(m.reactions ?? []).flatMap((r) => r.names)])
			)
		].filter((n) => n && n !== me)
	);

	async function send(body: string) {
		const r = await feed.send(body, rootId);
		onchange();
		return r;
	}
</script>

{#snippet content()}
	{#if feed.gone}
		<p class="aside">This thread is not available.</p>
	{:else}
		<MessageList
			{feed}
			readUpTo={Number.MAX_SAFE_INTEGER}
			{rootId}
			idPrefix="t"
			label="Thread messages"
			onedit={(body) => composer?.fill(body)}
		/>
	{/if}
{/snippet}

{#snippet foot()}
	{#if !feed.gone && feed.mayPost}
		<Composer
			bind:this={composer}
			onsend={send}
			onemoji={(e) => feed.recordEmoji(e)}
			placeholder="Reply in this thread"
			hint="Replies stay in this thread"
			{names}
		/>
	{:else if !feed.gone && feed.loaded}
		<p class="aside">This room is closed. The messages stay here.</p>
	{/if}
{/snippet}

{#if wide}
	<aside class="panel" aria-label="Thread">
		<header class="head">
			<h2>Thread</h2>
			<IconButton icon="close" label="Close thread" onclick={onclose} />
		</header>
		{@render content()}
		<div class="foot">{@render foot()}</div>
	</aside>
{:else}
	<Sheet bind:open title="Thread" side="right" size="tall" closeLabel="Close">
		{@render content()}
		{#snippet footer()}{@render foot()}{/snippet}
	</Sheet>
{/if}

<style>
	.panel {
		flex: none;
		display: flex;
		flex-direction: column;
		width: calc(var(--s-16) * 5.5);
		min-height: 0;
		border-inline-start: 1px solid var(--ln); /* raw-ok: a hairline between the room and its thread */
		background: var(--sf);
	}
	.head {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the thread's heading */
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.foot {
		flex: none;
		padding: var(--s-2) var(--s-3) var(--s-3);
		border-top: 1px solid var(--ln); /* raw-ok: a hairline over the thread's field */
	}
	.aside {
		margin: var(--s-3) var(--s-4);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
