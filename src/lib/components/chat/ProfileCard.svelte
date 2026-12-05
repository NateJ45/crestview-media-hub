<script lang="ts">
	// A person's card from a name in chat: a strip in their tint, the initial, the first name, and
	// actions. Only what the room already shows: no contact details, no full name, no team the
	// room does not reveal. "Message" appears only when the caller passes `onmessage` (direct
	// messages are a later step); "Mention" puts @name in the field.
	import { toneOf } from '#lib/chat-ui.js';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import ChatAvatar from './ChatAvatar.svelte';

	let {
		open = $bindable(false),
		name,
		me = false,
		place = '',
		onmention,
		onmessage
	}: {
		open?: boolean;
		name: string;
		/** The card is the reader's own. */
		me?: boolean;
		/** Where they were seen ("In AV"). */
		place?: string;
		onmention?: (name: string) => void;
		onmessage?: (name: string) => void;
	} = $props();
</script>

<Sheet bind:open title="Profile" width="narrow" closeLabel="Close">
	<div class="card" data-hue={toneOf(name)}>
		<div class="banner" aria-hidden="true"></div>
		<div class="face"><ChatAvatar {name} size="lg" /></div>
		<p class="nm">
			{name}{#if me}<span class="you">You</span>{/if}
		</p>
		{#if place}<p class="where">{place}</p>{/if}
	</div>
	{#snippet footer()}
		{#if onmention && !me}
			<Button
				variant="secondary"
				onclick={() => {
					open = false;
					onmention(name);
				}}
			>
				Mention
			</Button>
		{/if}
		{#if onmessage && !me}
			<Button
				onclick={() => {
					open = false;
					onmessage(name);
				}}
			>
				Message
			</Button>
		{/if}
	{/snippet}
</Sheet>

<style>
	.card {
		display: grid;
		gap: var(--s-1);
	}
	.banner {
		height: var(--s-16);
		border-radius: var(--r-sm);
		background: var(--huebg);
	}
	.face {
		margin: calc(var(--s-8) * -1) 0 0 var(--s-4);
		padding: var(--s-1);
		justify-self: start;
		border-radius: var(--r-pill);
		background: var(--card);
	}
	.nm {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-2) 0 0;
		color: var(--hue);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.you {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.where {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
