<script lang="ts">
	// "Only the AV team's leader can change who is on: Morgan." and a button that writes to them
	// (docs/DESIGN.md "Who can"). It stands where the control would have been. It draws nothing for a
	// reader who may do it and takes the names from the frame, so it needs no `{#if}` and no data.
	import { page } from '$app/state';
	import { mayDo, mayWrite, whoCanParts, writeWords, type WhoCanWhat } from '#lib/who-can.js';
	import { writeSheet, writeToLeads } from '#lib/write-leads.svelte.js';
	import Button from './Button.svelte';

	let {
		can,
		team = 'av',
		about = '',
		names = true
	}: {
		/** The thing they may not do: a key of WHO_CAN (#lib/who-can.ts). */
		can: WhoCanWhat;
		/** The team it is about. */
		team?: string;
		/** What is on screen, in a few words: the note starts with it ("Camera, Sunday, January 10"). */
		about?: string;
		/** False where the team's leaders are named right above it. */
		names?: boolean;
	} = $props();

	const who = $derived(page.data.whoLeads);
	const says = $derived(whoCanParts(team, can, names ? who : null));
	const ready = () => void writeSheet().catch(() => {});
</script>

{#if page.data.myRoles && !mayDo(page.data.myRoles, can, team)}
	<div class="who-can">
		<p>
			{says.says}
			{#if says.names}<strong>{says.names}</strong>{says.after}{/if}
		</p>
		{#if mayWrite(team, can, who)}
			<Button
				type="button"
				variant="secondary"
				size="sm"
				icon="chat"
				onpointerenter={ready}
				onfocus={ready}
				onclick={(e) => writeToLeads({ can, team, about, from: e.currentTarget as HTMLElement })}
			>
				{writeWords(team, can, who)}
			</Button>
		{/if}
	</div>
{/if}

<style>
	.who-can {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
	}
	p {
		flex: 1 1 16rem;
		min-width: 0;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
</style>
