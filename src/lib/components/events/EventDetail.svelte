<script lang="ts" module>
	/** The id of the one-role take form, for the sheet footer's submit button. */
	export const TAKE_FORM = 'event-take';
</script>

<script lang="ts">
	// The sheet body on /my/events: label-over-value facts (When, Where, Team, Notes), then
	// "Crew": each role with who has it (first names) and "I'll do this" on the roles this
	// person may take, then for a holder the receipt ("Add just this one") and "I can't now,
	// give it back". With exactly ONE role to take, its button is the sheet's footer instead
	// (the page draws it with `form={TAKE_FORM}`). A role for someone trained says so in a calm
	// line, never red. The person is the server's, never a field here.
	import { enhance } from '$app/forms';
	import { Badge, Button, Hidden, ListRow, StatusChip } from '#lib/components/ui/index.js';
	import Facts from './Facts.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		eventTimeWords,
		isClosed,
		openWords,
		placesOpen,
		type EventJobKey
	} from '#lib/events.js';
	import type { TeamId } from '#lib/teams.js';
	import { jobName } from '#lib/catalog.js';
	import { fmtDay } from '#lib/components/health/dates.js';

	type Role = {
		id: string;
		name: string;
		needs: number;
		jobKey: EventJobKey | null;
		/** One of this person's teams' roles. */
		join: boolean;
		places: { who: string; mine: boolean }[];
	};

	let {
		event,
		today,
		canTake,
		trained,
		problem = null,
		busy = $bindable(false)
	}: {
		event: {
			id: string;
			team: TeamId;
			teamWords: string;
			date: string;
			start: string;
			endTime: string | null;
			place: string;
			notes: string;
			status: 'open' | 'archived';
			roles: Role[];
		};
		today: string;
		canTake: boolean;
		trained: EventJobKey[];
		problem?: string | null;
		/** A take or give-back is running (the page's footer button reads it). */
		busy?: boolean;
	} = $props();

	const run =
		(took = false) =>
		() => {
			busy = true;
			return async ({
				result,
				update
			}: {
				result: { type: string };
				update: (o?: { reset?: boolean }) => Promise<void>;
			}) => {
				await update({ reset: false });
				busy = false;
				if (took && result.type === 'success')
					toast.show({ message: 'You have a place.', tone: 'ok' });
			};
		};
	const closed = $derived(isClosed(event, today));
	const mine = $derived(event.roles.filter((r) => r.places.some((p) => p.mine)));
	const mayTake = (r: Role) =>
		canTake &&
		r.join &&
		!closed &&
		!mine.length &&
		r.places.length < r.needs &&
		(!r.jobKey || trained.includes(r.jobKey));
	const who = (r: Role) =>
		r.places.map((p) => (p.mine ? `${p.who} (you)` : p.who)).join(', ') || 'Nobody yet';
	const takeable = $derived(event.roles.filter(mayTake));
	const onlyTrained = $derived(
		!mine.length && !closed && canTake && placesOpen(event) > 0 && !event.roles.some(mayTake)
	);
</script>

<div class="detail stack">
	<Facts
		rows={[
			{ label: 'When', value: `${fmtDay(event.date)}, ${eventTimeWords(event)}` },
			{ label: 'Where', value: event.place },
			{ label: 'Team', value: event.teamWords },
			{ label: 'Notes', value: event.notes, pre: true }
		]}
	/>

	{#if problem}<Notice bad>{problem}</Notice>{/if}

	<h3 class="crew">
		Crew
		<StatusChip label={closed ? 'Over' : openWords(event)} />
	</h3>
	{#if event.roles.length}
		<ul class="ui-list">
			{#each event.roles as r (r.id)}
				<ListRow
					title={`${r.name}${r.needs > 1 ? ` (${r.places.length} of ${r.needs})` : ''}`}
					meta={who(r)}
				>
					{#snippet status()}
						{#if r.jobKey}<Badge>{jobName(r.jobKey)} trained</Badge>{/if}
					{/snippet}
					{#snippet trailing()}
						{#if mayTake(r) && takeable.length > 1}
							<form method="POST" action="?/take&id={event.id}" use:enhance={run(true)}>
								<Hidden fields={{ role: r.id }} />
								<Button type="submit" size="sm" disabled={busy} aria-label="I'll do {r.name}">
									I'll do this
								</Button>
							</form>
						{/if}
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{:else}
		<p class="quiet">The crew is still being worked out.</p>
	{/if}

	{#if takeable.length === 1}
		<form id={TAKE_FORM} method="POST" action="?/take&id={event.id}" use:enhance={run(true)}>
			<Hidden fields={{ role: takeable[0].id }} />
		</form>
	{/if}

	{#if mine.length && !closed}
		<p class="receipt">
			<span>It is in your calendar feed, if you subscribed.</span>
			<Button
				href="/my/events/event.ics?id={encodeURIComponent(event.id)}"
				download
				data-sveltekit-reload
				variant="secondary"
				size="sm"
				icon="calendar"
			>
				Add just this one
			</Button>
		</p>
		<form method="POST" action="?/giveBack&id={event.id}" use:enhance={run()}>
			<Button type="submit" variant="quiet" disabled={busy}>I can't now, give it back</Button>
		</form>
	{:else if onlyTrained}
		<p class="quiet">
			The open places are for someone trained in that job. Ask your lead if you would like to learn
			it.
		</p>
	{/if}
</div>

<style>
	.detail h3 {
		margin: 0;
		font-size: var(--t-base);
	}
	.detail p {
		margin: 0;
	}
	.crew,
	.receipt {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.receipt {
		justify-content: space-between;
		color: var(--ink2);
	}
	.quiet {
		color: var(--ink2);
	}
</style>
