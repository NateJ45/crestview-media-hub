<script lang="ts">
	// The person's own panel at the foot of the chat rail (and of the phone's chat home): their
	// face with their presence, first name and chip, the status word (Online, Idle, Invisible), a
	// bell to Mentions and replies, and Chat settings (build A1: the full-screen page at
	// /my/chat/settings). Tapping the name opens the settings too.
	import { page } from '$app/state';
	import { firstNameOf, type Presence } from '#lib/chat.js';
	import { MENTIONS_HREF } from '#lib/chat-ui.js';
	import { presence } from '#lib/chat-presence.svelte.js';
	import IconButton from '../ui/IconButton.svelte';
	import ChatAvatar from './ChatAvatar.svelte';
	import OwnPanelSheet from './OwnPanelSheet.svelte';
	const mine = $derived(
		(page.data.chatMe as
			| {
					pid?: string;
					chip?: string;
					invisible?: boolean;
					quiet?: { pausedUntil: string | null; dnd: boolean };
			  }
			| undefined) ?? {}
	);
	let panel = $state(false);
	const me = $derived(
		typeof page.data.rota === 'string' && page.data.rota ? firstNameOf(page.data.rota) : ''
	);
	const status = $derived<Presence>(
		mine.invisible ? 'offline' : mine.pid && presence.map[mine.pid] === 'idle' ? 'idle' : 'online'
	);
	const word = $derived(
		mine.quiet?.dnd
			? 'Do not disturb'
			: mine.quiet?.pausedUntil
				? 'Paused'
				: mine.invisible
					? 'Invisible'
					: status === 'idle'
						? 'Idle'
						: 'Online'
	);
</script>

{#if me}
	<div class="you">
		<button type="button" class="who" aria-haspopup="dialog" onclick={() => (panel = true)}>
			<ChatAvatar name={me} pid={mine.pid} presence={status} />
			<span class="me">
				<span class="mn">
					<span class="nm">{me}</span>
					{#if mine.chip}<span class="chip">{mine.chip}</span>{/if}
				</span>
				<span class="ms">{word}</span>
			</span>
			<span class="visually-hidden">, status and notifications</span>
		</button>
		<IconButton icon="bell" label="Mentions and replies" href={MENTIONS_HREF} />
		<IconButton
			icon="cog"
			label="Chat settings"
			href="/my/chat/settings"
			data-tour="chat-settings"
		/>
	</div>
	<OwnPanelSheet bind:open={panel} />
{/if}

<style>
	.you {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-1);
		padding: var(--s-2);
		border-top: 1px solid var(--ln); /* raw-ok: a hairline above the person's own panel */
		background: var(--sf);
	}
	.who {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		min-height: var(--s-12);
		padding: var(--s-1);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
	}
	.who:hover {
		background: var(--sf2);
	}
	.me {
		flex: 1;
		display: grid;
		min-width: 0;
		line-height: var(--lh-snug);
	}
	.mn {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		min-width: 0;
	}
	.nm,
	.ms {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.nm {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.chip {
		flex: none;
		padding: 0 var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.ms {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (pointer: coarse) {
		.who {
			min-height: var(--tap);
		}
	}
</style>
