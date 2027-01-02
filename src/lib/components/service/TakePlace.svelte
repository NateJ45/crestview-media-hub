<script lang="ts">
	// An open place its reader may take themselves, pressed where they met it: a "1 needed" on a date
	// or in Many weeks. It says why it is offered and what taking it does, then "I'll do it"
	// (`takeJob`: one save, with Undo). "Ask the leaders" is for somebody who knows who else could.
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/index.js';
	import type { OpenJob } from '#lib/server/slot-offers.js';
	import { takeJob } from '#lib/take-job.js';
	import { mayWrite, writeWords } from '#lib/who-can.js';
	import { writeToLeads } from '#lib/write-leads.svelte.js';
	import PanelFoot from './PanelFoot.svelte';

	let {
		job,
		team,
		about,
		ondone
	}: {
		job: OpenJob;
		/** Whose leaders a note goes to. */
		team: string;
		/** The place in a few words: a note starts with it. */
		about: string;
		ondone: () => void;
	} = $props();

	const who = $derived(page.data.whoLeads);
	let busy = $state(false);
	async function take() {
		if (busy) return;
		busy = true;
		const on = await takeJob(job);
		busy = false;
		if (on) ondone();
	}
</script>

<p>You are trained for this and free that day. Taking it also says you'll be there.</p>

<PanelFoot>
	{#if mayWrite(team, 'on', who)}
		<Button
			variant="secondary"
			icon="chat"
			onclick={(e) =>
				writeToLeads({ can: 'on', team, about, from: e.currentTarget as HTMLElement })}
		>
			{writeWords(team, 'on', who)}
		</Button>
	{/if}
	<Button {busy} busyLabel="Putting you on" onclick={take}>I'll do it</Button>
</PanelFoot>

<style>
	p {
		margin: 0;
		line-height: var(--lh-body);
	}
</style>
