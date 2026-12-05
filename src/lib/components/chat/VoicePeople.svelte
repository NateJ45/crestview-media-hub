<script lang="ts">
	// Under a room in the rail: who is in its voice call (first names, opaque ids from the hub), shown
	// only to people who can read that room (the hub leaves other rooms out of its list). Draws
	// nothing when the call is empty.
	import { voice } from '#lib/voice-client.svelte.js';
	import VoicePerson from './VoicePerson.svelte';
	import { RAIL_PEOPLE } from '#lib/voice.js';

	let { room }: { room: string } = $props();

	const list = $derived(voice.people[room] ?? []);
	// A big call lists the first few (you first), then a count, like a stage's audience.
	const shown = $derived(
		list.length > RAIL_PEOPLE
			? [...list].sort((a, b) => +b.me - +a.me).slice(0, RAIL_PEOPLE - 1)
			: list
	);
	const more = $derived(list.length - shown.length);
	const inCall = $derived(voice.room === room);
</script>

{#if list.length}
	<ul class="vpl" aria-label="In voice, {list.length}">
		{#each shown as p (p.id)}
			<li>
				<VoicePerson
					name={p.name}
					me={p.me}
					muted={p.me && inCall ? voice.muted : p.muted}
					speaking={inCall && !!voice.speaking[p.me ? 'me' : p.id]}
				/>
			</li>
		{/each}
		{#if more}
			<li class="more">{more} more listening</li>
		{/if}
	</ul>
{/if}

<style>
	.vpl {
		display: grid;
		margin: 0;
		padding: 0 0 var(--s-1) calc(var(--s-8) + var(--s-1));
		list-style: none;
	}
	.more {
		display: flex;
		align-items: center;
		min-height: var(--s-10);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
</style>
