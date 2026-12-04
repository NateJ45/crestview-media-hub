<script lang="ts">
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	// The "Crew" sheet body on /admin/events: per role a small heading ("1 of 2" and the job
	// badge), the people on it as ListRows ("Took it themselves" or "Put in", a neutral "Learning"
	// badge, never red) with "Take off", and "Put someone in" while places are open. The pick
	// list carries opaque keys and short labels only; the server resolves and checks the key.
	import { enhance } from '$app/forms';
	import { Badge, Button, Field, Hidden, ListRow } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { JOB_WORDS, crewWords, eventTimeWords, type EventJobKey } from '#lib/events.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
	import { fmtDay } from '#lib/components/health/dates.js';

	type Place = { id: string; label: string; source: 'taken' | 'assigned'; learning: boolean };
	type Role = {
		id: string;
		name: string;
		needs: number;
		jobKey: EventJobKey | null;
		places: Place[];
	};

	let {
		event,
		closed,
		picks,
		problem = null
	}: {
		event: {
			id: string;
			team: TeamId;
			date: string;
			start: string;
			endTime: string | null;
			roles: Role[];
		};
		closed: boolean;
		/** That team's people: an opaque key and first name with last initial. */
		picks: { value: string; label: string }[];
		problem?: string | null;
	} = $props();

	let busy = $state(false);
	let pick = $state<Record<string, string>>({});
	const run = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			// The person just put in leaves every pick list, so no stale choice stays armed.
			pick = {};
			busy = false;
		};
	};
	const choices = (r: Role) => picks.filter((p) => !r.places.some((x) => x.label === p.label));
</script>

<div class="stack">
	<p class="head">
		<strong>{fmtDay(event.date)}, {eventTimeWords(event)}</strong>
		<Badge>{TEAM_LABELS[event.team]}</Badge>
		<Badge>{crewWords(event)}</Badge>
	</p>
	{#if problem}<Notice bad>{problem}</Notice>{/if}
	{#if !event.roles.length}
		<EmptyState variant="line" title="No roles yet. Edit the event to say what crew it needs." />
	{/if}
	{#each event.roles as r (r.id)}
		<section class="stack">
			<h3>
				{r.name}
				<span class="quiet">{r.places.length} of {r.needs}</span>
				{#if r.jobKey}<Badge>{JOB_WORDS[r.jobKey]} trained</Badge>{/if}
			</h3>
			{#if r.places.length}
				<ul class="ui-list">
					{#each r.places as p (p.id)}
						<ListRow title={p.label} meta={p.source === 'taken' ? 'Took it themselves' : 'Put in'}>
							{#snippet status()}
								{#if p.learning}<Badge>Learning</Badge>{/if}
							{/snippet}
							{#snippet trailing()}
								{#if !closed}
									<form method="POST" action="?/unassign&id={event.id}" use:enhance={run}>
										<Hidden fields={{ place: p.id }} />
										<Button
											type="submit"
											variant="quiet"
											size="sm"
											disabled={busy}
											aria-label="Take {p.label} off {r.name}"
										>
											Take off
										</Button>
									</form>
								{/if}
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			{/if}
			{#if !closed && r.places.length < r.needs}
				{@const options = choices(r)}
				{#if options.length}
					<form method="POST" action="?/assign&id={event.id}" use:enhance={run} class="put-in">
						<Hidden fields={{ role: r.id }} />
						<Field
							label="Put someone in"
							id="pick-{r.id}"
							name="person"
							type="select"
							options={[{ value: '', label: 'Choose someone' }, ...options]}
							bind:value={() => pick[r.id] ?? '', (v) => (pick[r.id] = v)}
						/>
						<Button type="submit" disabled={busy || !pick[r.id]}>Put in</Button>
					</form>
				{:else}
					<p class="quiet">Everyone on the team is already on this role.</p>
				{/if}
			{/if}
		</section>
	{/each}
</div>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
	}
	h3 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-base);
	}
	.put-in {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-2);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
</style>
