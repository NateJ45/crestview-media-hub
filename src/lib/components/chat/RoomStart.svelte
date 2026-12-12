<script lang="ts">
	// The top of a room's history, once every earlier message has been read: the room's tile,
	// "This is the start of #room", who can read it and its topic. A direct message shows the
	// other person's face and a link to their card instead. Quiet and left-aligned, so it reads
	// as the first thing in the list and never as a welcome screen (that is `WelcomeCard`, for a
	// room with nothing in it yet).
	import Icon from '../Icon.svelte';
	import IconTile from '../ui/IconTile.svelte';
	import ChatAvatar from './ChatAvatar.svelte';

	let {
		label,
		sem = 'chat',
		seenBy,
		topic = '',
		person = null,
		onperson
	}: {
		label: string;
		/** The room's tile (a semantics key, `roomSem`). */
		sem?: string;
		seenBy: string;
		topic?: string;
		/** A direct message with one person: their face and card. */
		person?: { pid: string; name: string } | null;
		onperson?: (name: string, anchor: HTMLElement, pid?: string) => void;
	} = $props();
</script>

<section class="start" aria-label="Start of {person ? person.name : label}">
	{#if person}
		<ChatAvatar name={person.name} pid={person.pid} size="lg" />
		<h2>This is the start of your conversation with {person.name}</h2>
		{#if onperson}
			<button
				type="button"
				class="card"
				onclick={(e) => onperson(person.name, e.currentTarget, person.pid)}
			>
				View {person.name}'s profile
			</button>
		{/if}
	{:else}
		<IconTile {sem} size="lg" />
		<h2>This is the start of {label}</h2>
		{#if topic}<p class="topic">{topic}</p>{/if}
		<p class="who"><Icon name="lock" size={12} /> <span>{seenBy}</span></p>
	{/if}
</section>

<style>
	.start {
		display: grid;
		justify-items: start;
		gap: var(--s-2);
		padding-bottom: var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the first thing in the room */
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	h2 {
		margin: var(--s-1) 0 0;
		color: var(--ink);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
		overflow-wrap: anywhere;
	}
	.topic,
	.who {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.card {
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring);
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.card:hover {
		background: var(--sf2);
	}
	.card:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	@media (pointer: coarse) {
		.card {
			min-height: var(--tap);
		}
	}
</style>
