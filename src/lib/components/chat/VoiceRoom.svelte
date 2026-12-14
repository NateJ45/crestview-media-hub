<script lang="ts">
	// A room page while its call view is open (docs/REFERENCE.md "Team chat", "Voice rooms"; DESIGN.md "Voice
	// rooms"): the call's tiles and dock, with the room's messages beside them from 1024px (the
	// room itself, embedded). On a phone the call fills the screen and "Messages" folds back to the
	// room, whose bar over the composer brings the call back. Otherwise it is the room as always.
	import { serviceName } from '#lib/catalog.js';
	import { onMount, type ComponentProps } from 'svelte';
	import ChatRoom from './ChatRoom.svelte';
	import VoiceStage from './VoiceStage.svelte';
	import { voice } from '#lib/voice-client.svelte.js';

	type Props = ComponentProps<typeof ChatRoom>;
	let { room, sunday = null }: { room: Props['room']; sunday?: Props['sunday'] } = $props();

	const stage = $derived(voice.room === room.id && voice.stageOpen);
	const label = $derived(sunday ? `${serviceName(sunday.ticket.service)} crew` : room.label);
	let wide = $state(false);
	onMount(() => {
		const q = window.matchMedia('(min-width: 1024px)');
		const set = () => (wide = q.matches);
		set();
		q.addEventListener('change', set);
		return () => q.removeEventListener('change', set);
	});
</script>

{#if stage}
	<div class="call">
		<VoiceStage room={room.id} {label} />
		{#if wide}
			<aside class="talk" aria-label="Messages in {label}">
				<ChatRoom {room} {sunday} embedded />
			</aside>
		{/if}
	</div>
{:else}
	<ChatRoom {room} {sunday} />
{/if}

<style>
	.call {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		height: 100%;
		min-height: 0;
	}
	.talk {
		display: flex;
		flex-direction: column;
		min-height: 0;
		padding: var(--s-2) var(--s-3) 0;
		border-inline-start: 1px solid var(--ln); /* raw-ok: the hairline beside the call's messages */
	}
	@media (min-width: 1024px) {
		.call {
			grid-template-columns: minmax(0, 1fr) minmax(0, calc(var(--s-16) * 5.5));
		}
	}
</style>
