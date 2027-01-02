<script lang="ts">
	// A quiet "Suggest a fix" link-button, so a volunteer can say a drill, tour or screen reads wrong
	// without hunting for the menu: the Feedback sheet with a starting line. Shown only to people who
	// may send feedback (docs/DESIGN.md "Feedback sheet"). On a guide or a lesson (`about`) it is not
	// about the hub at all: it is a note to whoever can change those words, by name, with a link to
	// the page ("Who can"), and the Feedback sheet only for a reader chat is not open to.
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import { can } from '#lib/capabilities.js';
	import { mayWrite, type WhoCanWhat } from '#lib/who-can.js';
	import { writeSheet, writeToLeads } from '#lib/write-leads.svelte.js';
	import { openFeedback } from './feedback-state.svelte.js';

	let {
		doing = 'Words on this screen',
		kind = 'confusing',
		label = 'Suggest a fix',
		row = false,
		onopen,
		about = '',
		team = 'av',
		what = 'guide'
	}: {
		/** The guide or the lesson it is about, by name: `the guide "Microphones"`. */
		about?: string;
		/** Whose leaders look after it (`guideTeam`). */
		team?: string;
		/** The thing they may not change themselves: a key of WHO_CAN. */
		what?: WhoCanWhat;
		/** The starting "What were you doing?" line. */
		doing?: string;
		/** A kind id from FEEDBACK_KINDS. */
		kind?: string;
		label?: string;
		/** One of a list of quiet buttons (the card beside a guide): drawn as they are. */
		row?: boolean;
		/** Runs just before the sheet opens (close another sheet first). */
		onopen?: () => void;
	} = $props();

	const note = $derived(!!about && mayWrite(team, what, page.data.whoLeads));
	const ready = () => {
		if (note) void writeSheet().catch(() => {});
	};
	function press(e: MouseEvent) {
		const from = e.currentTarget as HTMLElement;
		onopen?.();
		if (note) writeToLeads({ can: what, team, about, link: page.url.pathname, from });
		else openFeedback({ kind, doing });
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
