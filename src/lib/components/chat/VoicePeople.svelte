<script lang="ts">
	// Under a room in the rail: who is in its voice call (first names, opaque ids from the hub), shown
	// only to people who can read that room (the hub leaves other rooms out of its list). Draws
	// nothing when the call is empty.
	import { voice } from '#lib/voice-client.svelte.js';
	import VoicePerson from './VoicePerson.svelte';

	let { room }: { room: string } = $props();

	const list = $derived(voice.people[room] ?? []);
	const inCall = $derived(voice.room === room);
</script>

{#if list.length}
	<ul class="vpl" aria-label="In voice, {list.length}">
		{#each list as p (p.id)}
			<li>
				<VoicePerson
					name={p.name}
					me={p.me}
					muted={p.me && inCall ? voice.muted : p.muted}
					speaking={inCall && !!voice.speaking[p.me ? 'me' : p.id]}
				/>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.vpl {
		display: grid;
		margin: 0;
		padding: 0 0 var(--s-1) calc(var(--s-8) + var(--s-1));
		list-style: none;
	}
</style>
