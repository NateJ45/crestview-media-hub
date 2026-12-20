<script lang="ts">
	// "I can't make it" in the shared Sheet: a bottom sheet on phones, a dialog from 1024px.
	// Esc, the Close button and "Keep my Sunday" all close it.
	import { Sheet } from '#lib/components/ui/index.js';
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import type { CoverMap } from '#lib/server/requests.js';
	import type { CantState, WorshipAsk } from '#lib/cant-words.js';
	import { dayDate } from '#lib/team.js';
	import CantMakeItForm from './CantMakeItForm.svelte';

	let {
		card = $bindable(null),
		coordinators,
		cover = {},
		worship = [],
		onsent
	}: {
		card: SundayCard | null;
		coordinators: string;
		cover?: CoverMap;
		/** Told once the leaders have it (the home then sends the other teams' answers). */
		onsent?: (given: CantState) => void;
		/** Band seats and choir Sundays the same answer is for. */
		worship?: { ask: WorshipAsk; what: string }[];
	} = $props();

	// Keep the last card while the sheet slides away, so its content does not vanish mid-close.
	let shown = $state<SundayCard | null>(null);
	let open = $state(false);
	let sent = $state(false);

	$effect(() => {
		if (card) {
			shown = card;
			sent = false;
			open = true;
		}
	});
	$effect(() => {
		if (!open) card = null;
	});
</script>

<Sheet
	bind:open
	title={sent
		? 'Thanks for telling us'
		: shown
			? `Can't make ${dayDate(shown.date)}?`
			: "Can't make it?"}
>
	{#if shown}
		{#key shown.id}
			<CantMakeItForm
				card={shown}
				{coordinators}
				cover={cover[shown.id] ?? {}}
				onclose={() => (open = false)}
				{worship}
				onsent={(given) => {
					sent = true;
					onsent?.(given);
				}}
			/>
		{/key}
	{/if}
</Sheet>
