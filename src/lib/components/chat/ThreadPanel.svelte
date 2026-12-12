<script lang="ts">
	// One thread beside its room: the root message, then its replies, with its own field that posts
	// with `replyTo`. From 1024px it is a right column inside the room view; below that the same
	// content is a Sheet from the right. It follows its room (a reload there reloads this) and tells
	// the room when it changed (a reply was sent), so the "N replies" link stays true.
	import { onDestroy, onMount, untrack } from 'svelte';
	import { Feed } from '#lib/chat-client.svelte.js';
	import Button from '../ui/Button.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Composer from './Composer.svelte';
	import MessageList from './MessageList.svelte';

	let {
		room,
		rootId,
		roomLabel = '',
		me,
		roomLoads,
		onclose,
		onchange
	}: {
		room: string;
		rootId: number;
		/** The room's name, under "Thread" in the header. */
		roomLabel?: string;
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

	// "Also send to <room>": ticked per reply, off again after each send (Slack's way).
	let alsoSend = $state(false);
	async function send(body: string) {
		const r = await feed.send(body, rootId, null, alsoSend);
		if (r.ok) alsoSend = false;
		onchange();
		return r;
	}
	let followNote = $state('');
	async function toggleFollow() {
		const want = !feed.following;
		followNote = (await feed.follow(want))
			? want
				? 'You will see this thread under Threads.'
				: 'You left this thread. New replies will not mark Threads.'
			: 'That did not save. Try again in a moment.';
	}
	// Opening a thread (or a new reply landing in it while open) is seeing it.
	$effect(() => {
		if (feed.loads) untrack(() => feed.markThreadRead());
	});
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

{#snippet followBar()}
	{#if !feed.gone && feed.following !== null}
		<div class="follow">
			<Button type="button" variant="quiet" size="sm" onclick={toggleFollow}>
				{feed.following ? 'Unfollow thread' : 'Follow thread'}
			</Button>
			{#if followNote}<span class="fnote" role="status">{followNote}</span>{/if}
		</div>
	{/if}
{/snippet}

{#snippet foot()}
	{#if !feed.gone && feed.mayPost}
		<label class="also">
			<input type="checkbox" bind:checked={alsoSend} />
			<span>Also send to {roomLabel ? `#${roomLabel}` : 'the room'}</span>
		</label>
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
			<div class="titles">
				<h2>Thread</h2>
				{#if roomLabel}<p class="in">in {roomLabel}</p>{/if}
			</div>
			<IconButton icon="close" label="Close thread" onclick={onclose} />
		</header>
		{@render followBar()}
		{@render content()}
		<div class="foot">{@render foot()}</div>
	</aside>
{:else}
	<Sheet bind:open title="Thread" side="right" size="tall" closeLabel="Close">
		{@render followBar()}
		{@render content()}
		{#snippet footer()}{@render foot()}{/snippet}
	</Sheet>
{/if}

<style>
	/* A right column the height of the room, a hairline from it, slid in on open. */
	.panel {
		flex: none;
		display: flex;
		flex-direction: column;
		width: calc(var(--s-16) * 5.75);
		min-height: 0;
		border-inline-start: 1px solid var(--ln); /* raw-ok: a hairline between the room and its thread */
		background: var(--sf);
		animation: slide-in var(--dur-2) var(--ease-out);
	}
	@keyframes slide-in {
		from {
			opacity: 0;
			transform: translateX(var(--s-4));
		}
	}
	.head {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: var(--s-12);
		padding: var(--s-1) var(--s-2) var(--s-1) var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the thread's heading */
	}
	/* One line, level with the room's header bar: "Thread", then where it is. */
	.titles {
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.in {
		margin: 0;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.foot {
		flex: none;
		padding: var(--s-1) var(--s-3) var(--s-3);
	}
	.follow {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-1) var(--s-3);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the follow bar */
	}
	.fnote {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.also {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--s-10);
		padding: 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.also input {
		inline-size: var(--s-5);
		block-size: var(--s-5);
		accent-color: var(--acc);
	}
	@media (pointer: coarse) {
		.also {
			min-height: var(--tap);
		}
	}
	.aside {
		margin: var(--s-3) var(--s-4);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.panel {
			animation: fade-in var(--dur-2) var(--ease-out);
		}
		@keyframes fade-in {
			from {
				opacity: 0;
			}
		}
	}
</style>
