<script lang="ts">
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	// The "Crew" sheet body on /admin/events: per role a small heading ("1 of 2" and the job
	// badge), the people on it as ListRows ("Took it themselves" or "Put in", a neutral "Learning"
	// badge, never red) with "Take off", and "Put someone in" while places are open. The pick
	// list carries opaque keys and short labels only; the server resolves and checks the key.
	import { putIn, takeOff } from '#lib/events-crew-client.js';
	import { Badge, Button, ListRow } from '#lib/components/ui/index.js';
	import RowSelect from '#lib/components/admin/RowSelect.svelte';
	import { jobName } from '#lib/catalog.js';
	import { crewWords, eventTimeWords, type EventJobKey } from '#lib/events.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
	import { fmtDay } from '#lib/components/health/dates.js';

	type Place = { id: string; label: string; source: 'taken' | 'assigned'; learning: boolean };
	type Role = {
		id: string;
		name: string;
		needs: number;
		jobKey: EventJobKey | null;
		team: TeamId;
		/** One of this leader's teams' roles: theirs to fill. */
		mine: boolean;
		places: Place[];
	};

	let {
		event,
		closed,
		picks
	}: {
		event: {
			id: string;
			teamWords: string;
			date: string;
			start: string;
			endTime: string | null;
			roles: Role[];
		};
		closed: boolean;
		/** Each team's people: an opaque key and first name with last initial. */
		picks: Partial<Record<TeamId, { value: string; label: string }[]>>;
	} = $props();

	let busy = $state(false);
	async function act(run: () => Promise<void>) {
		busy = true;
		await run();
		busy = false;
	}
	const people = (r: Role) => picks[r.team] ?? [];
	const choices = (r: Role) => people(r).filter((p) => !r.places.some((x) => x.label === p.label));
</script>

<div class="stack">
	<p class="head">
		<strong>{fmtDay(event.date)}, {eventTimeWords(event)}</strong>
		<Badge>{event.teamWords}</Badge>
		<Badge>{crewWords(event)}</Badge>
	</p>
	{#if !event.roles.length}
		<EmptyState variant="line" title="No roles yet. Edit the event to say what crew it needs." />
	{/if}
	{#each event.roles as r (r.id)}
		<section class="stack">
			<h3>
				{r.name}
				<span class="quiet">{r.places.length} of {r.needs}</span>
				{#if r.jobKey}<Badge>{jobName(r.jobKey)} trained</Badge>{/if}
			</h3>
			{#if r.places.length}
				<ul class="ui-list">
					{#each r.places as p (p.id)}
						<ListRow title={p.label} meta={p.source === 'taken' ? 'Took it themselves' : 'Put in'}>
							{#snippet status()}
								{#if p.learning}<Badge>Learning</Badge>{/if}
							{/snippet}
							{#snippet trailing()}
								{#if !closed && r.mine}
									<Button
										type="button"
										variant="quiet"
										size="sm"
										disabled={busy}
										aria-label="Take {p.label} off {r.name}"
										onclick={() =>
											act(() =>
												takeOff(
													event.id,
													r.id,
													p.id,
													p.label,
													r.name,
													people(r).find((x) => x.label === p.label)?.value ?? null
												)
											)}
									>
										Take off
									</Button>
								{/if}
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			{/if}
			{#if !r.mine}
				<p class="quiet">{TEAM_LABELS[r.team]}’s leaders fill this one.</p>
			{:else if !closed && r.places.length < r.needs}
				{@const options = choices(r)}
				{#if options.length}
					{#key r.places.length}
						<RowSelect
							value=""
							{busy}
							label="Put someone on {r.name}"
							options={[{ value: '', label: 'Put someone in' }, ...options]}
							onpick={(v) =>
								v &&
								act(() =>
									putIn(
										event.id,
										r.id,
										v,
										options.find((o) => o.value === v)?.label ?? 'They',
										r.name
									)
								)}
						/>
					{/key}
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
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
</style>
