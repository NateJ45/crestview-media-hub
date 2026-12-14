<script lang="ts">
	// The live back-channel (team chat step 5, docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): during a live
	// run, crew who may open today's crew room read and write it in a Sheet over the cue screen.
	// Drawn only when /my/chat/live finds an open crew room for this service (chat off, no crew
	// room or no access is a 404 and nothing shows). The button carries a neutral count of unread
	// messages: never a pulse, never a sound, never red. The feed is ours, so the count follows the
	// socket nudge while the sheet is shut; the room inside reuses it (`shared`). Threads stay in
	// the full room, so the sheet never opens a second overlay.
	import { serviceName } from '#lib/catalog.js';
	import { onDestroy, onMount } from 'svelte';
	import { page } from '$app/state';
	import { Feed } from '#lib/chat-client.svelte.js';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import ChatRoom from '../chat/ChatRoom.svelte';

	type Room = {
		id: string;
		label: string;
		seenBy: string;
		prompts: string[];
		mayPost: boolean;
		pin: boolean;
		pictures?: boolean;
		moveToLibrary?: boolean;
	};

	let { service, open = $bindable(false) }: { service: string; open?: boolean } = $props();

	let room = $state<Room | null>(null);
	let crew = $state('');
	let feed = $state<Feed | null>(null);
	const me = $derived(String(page.data.rota ?? '').split(' ')[0]);

	onMount(async () => {
		try {
			const res = await fetch(`/my/chat/live?service=${encodeURIComponent(service)}`, {
				headers: { accept: 'application/json' }
			});
			if (!res.ok) return;
			const d = (await res.json()) as { room: Room; service: string };
			room = d.room;
			crew = d.service;
			feed = new Feed(d.room.id, me);
			feed.start(page.data.realtimeUrl as string | undefined);
		} catch {
			// Offline or chat off: no button, the cue screen is unchanged.
		}
	});
	onDestroy(() => feed?.stop());

	// Shutting the sheet refreshes the count (the room marked itself read while it was open).
	let wasOpen = false;
	$effect(() => {
		if (wasOpen && !open) void feed?.load();
		wasOpen = open;
	});

	const count = $derived(open ? 0 : (feed?.unread ?? 0));
</script>

{#if room && feed}
	<span class="lchat">
		<Button
			variant="secondary"
			size="sm"
			icon="chat"
			aria-label={count ? `Crew chat, ${count} unread` : 'Crew chat'}
			title="Crew chat"
			onclick={() => (open = true)}
		>
			<span class="lc-word">Crew chat</span>
			{#if count}<span class="n" aria-hidden="true">{count > 99 ? '99+' : count}</span>{/if}
		</Button>
	</span>

	<Sheet
		bind:open
		title="{serviceName(crew)} crew"
		side="right"
		size="tall"
		closeLabel="Back to the cues"
	>
		<div class="room" data-hold-moments>
			<ChatRoom {room} shared={feed} embedded />
		</div>
	</Sheet>
{/if}

<style>
	.lchat {
		display: inline-flex;
		flex: none;
	}
	.n {
		display: inline-grid;
		place-items: center;
		min-width: var(--s-5);
		height: var(--s-5);
		padding: 0 var(--s-1);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-none);
	}
	.room {
		display: flex;
		flex-direction: column;
		height: min(70dvh, 40rem);
		min-height: 0;
	}
	/* On a phone the word goes and the icon (with its label) stays, as the Screen button does. */
	@media (max-width: 719.98px) {
		.lc-word {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
</style>
