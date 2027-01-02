<script lang="ts">
	// "Suggest a fix" on a guide or a lesson. It is not about the hub: it is a note to whoever can
	// change those words, by name, with a link to the page (docs/DESIGN.md "Who can"), and the
	// Feedback sheet only for a reader chat is not open to. Words that live in the code (drills,
	// tours, trainers) have `feedback/SuggestFix`, which every signed-in page carries: it stays small.
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import { can } from '#lib/capabilities.js';
	import { mayWrite, type WhoCanWhat } from '#lib/who-can.js';
	import { writeSheet, writeToLeads } from '#lib/write-leads.svelte.js';
	import { openFeedback } from '../feedback/feedback-state.svelte.js';

	let {
		name,
		team,
		what = 'guide',
		label = 'Suggest a fix',
		row = false
	}: {
		/** What it is, by name: `guide "Microphones"`, `lesson "The booth"`. */
		name: string;
		/** Whose leaders look after it (`guideTeam`). */
		team: string;
		/** The thing they may not change themselves: a key of WHO_CAN. */
		what?: WhoCanWhat;
		label?: string;
		/** One of a list of quiet buttons (the card beside a guide): drawn as they are. */
		row?: boolean;
	} = $props();

	const note = $derived(mayWrite(team, what, page.data.whoLeads));
	const ready = () => {
		if (note) void writeSheet().catch(() => {});
	};
	function press(e: MouseEvent) {
		const from = e.currentTarget as HTMLElement;
		if (note)
			writeToLeads({ can: what, team, about: `the ${name}`, link: page.url.pathname, from });
		else openFeedback({ kind: 'confusing', doing: `Reading the ${name}` });
	}
</script>

{#if !can(page.data.myRoles, 'feedback.send')}
	<!-- Somebody who may not send feedback has nothing here. -->
{:else if row}
	<Button variant="quiet" icon="edit" onpointerenter={ready} onfocus={ready} onclick={press}>
		{label}
	</Button>
{:else}
	<button type="button" class="fix" onpointerenter={ready} onfocus={ready} onclick={press}>
		<Icon name="edit" size={16} />{label}
	</button>
{/if}

<style>
	.fix {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		transition: color var(--dur-1) var(--press);
	}
	.fix:hover {
		color: var(--ink);
	}
	.fix:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
