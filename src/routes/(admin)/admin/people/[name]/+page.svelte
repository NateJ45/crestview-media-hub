<script lang="ts">
	// One person: how to reach them and what they like (Roster), how far along each job's
	// learning path they are (sign off Sunday steps here), their next Sundays and recent swaps.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import { Badge, Button, Card, EmptyState, StatTile } from '#lib/components/ui/index.js';
	import { STEP_INFO } from '#lib/training-paths.js';
	import { longDate } from '#lib/team.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const canSign = $derived(can(page.data.myRoles, 'rota.edit'));
	const guideTitle = (slug: string) =>
		data.guides.find((g) => g.slug === slug)?.title ?? 'the guide';

	let job = $state('');
	$effect.pre(() => {
		if (!job || !data.paths.some((p) => p.job === job))
			job = (data.paths.find((p) => p.level === 'Training') ?? data.paths[0]).job;
	});
	const path = $derived(data.paths.find((p) => p.job === job) ?? data.paths[0]);
	let busy = $state<string | null>(null);
	const done = (id: string) => {
		busy = id;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = null;
		};
	};
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
	const rate = $derived(
		data.confirm.of ? `${Math.round((100 * data.confirm.yes) / data.confirm.of)}%` : 'None yet'
	);
	const prefs = $derived(
		[
			['Never on', data.person.prefs.never],
			['Likes to serve with', data.person.prefs.with],
			['Rather not with', data.person.prefs.notWith],
			['Favourite job', data.person.prefs.fav]
		].filter(([, v]) => v)
	);
</script>

<AdminHeader title={data.person.rota} lede={data.person.full}>
	{#snippet meta()}
		<Badge tone={data.person.status === 'On rota' ? 'ok' : 'neutral'}>{data.person.status}</Badge>
	{/snippet}
	{#snippet actions()}
		<Button href="/admin/people" variant="secondary">Everyone</Button>
	{/snippet}
</AdminHeader>

{#if form?.message}
	<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
		{form.message}
	</p>
{/if}

<div class="dash">
	<div class="s-4 m-12 tile">
		<StatTile
			label="Last signed in"
			value={data.lastSignIn ? fmtAgo(data.lastSignIn) : 'Not yet'}
		/>
	</div>
	<div class="s-4 m-12 tile">
		<StatTile
			label={`Said "I'll be there", last ${data.confirm.weeks} weeks`}
			value={rate}
			hint={data.confirm.of ? `${data.confirm.yes} of ${data.confirm.of} Sundays` : undefined}
		/>
	</div>
	<div class="s-4 m-12 tile">
		<StatTile
			label="Coming up"
			value={`${data.upcoming.filter((u) => u.jobs.length).length}`}
			hint="Sundays with a job"
		/>
	</div>

	<Card class="s-8 m-12" title="Learning" figure={`${path.done} of ${path.total}`}>
		<div class="jobs" role="group" aria-label="Which job">
			{#each data.paths as p (p.job)}
				<button
					type="button"
					class="chip"
					class:on={p.job === job}
					aria-pressed={p.job === job}
					style:--job={`var(--${p.tone})`}
					onclick={() => (job = p.job)}
				>
					<span class="dot" aria-hidden="true"></span>{p.label}
					<span class="count">{p.level || `${p.done} of ${p.total}`}</span>
				</button>
			{/each}
		</div>
		<p class="lvl">
			Training tab for {path.label}:
			<Badge tone={levelTone(path.level)}>{path.level || 'Not filled in'}</Badge>
			{#if !data.trainingName}<span class="adm-muted">(no row on the Training tab)</span>{/if}
		</p>
		<PathSteps steps={path.steps} nextId={path.nextId} tone={path.tone} {guideTitle}>
			{#snippet action(s)}
				{#if canSign && STEP_INFO[s.kind].who === 'coordinator'}
					{#if s.mark}
						<form method="POST" action="?/undo" use:enhance={() => done(s.id)}>
							<input type="hidden" name="job" value={path.job} />
							<input type="hidden" name="step" value={s.id} />
							<Button type="submit" variant="quiet" disabled={busy === s.id}>
								Take the sign-off back
							</Button>
						</form>
					{:else}
						<form class="sign" method="POST" action="?/signOff" use:enhance={() => done(s.id)}>
							<input type="hidden" name="job" value={path.job} />
							<input type="hidden" name="step" value={s.id} />
							<label class="lab" for={`sun-${s.id}`}>Which Sunday</label>
							<select id={`sun-${s.id}`} class="adm-select" name="sunday" required>
								{#each data.sundays as d (d)}<option value={d}>{longDate(d)}</option>{/each}
							</select>
							<label class="lab" for={`note-${s.id}`}>Note (optional)</label>
							<input id={`note-${s.id}`} class="input" name="note" maxlength="200" />
							<Button type="submit" icon="check" disabled={busy === s.id}>Sign off</Button>
						</form>
					{/if}
				{/if}
			{/snippet}
		</PathSteps>
	</Card>

	<div class="s-4 m-12 side">
		<Card title="How to reach them">
			<dl class="facts">
				<dt>Email</dt>
				<dd>
					{#if data.person.email}<a href={`mailto:${data.person.email}`}>
							{data.person.email}
						</a>{:else}Not on the Roster{/if}
				</dd>
				{#if data.person.best}<dt>Best way</dt>
					<dd>{data.person.best}</dd>{/if}
			</dl>
		</Card>
		<Card title="What they would like">
			<dl class="facts">
				<dt>Services</dt>
				<dd>{data.person.services || 'Either'}</dd>
				<dt>How often</dt>
				<dd>{data.person.maxPerMonth || 'Not said'}</dd>
				{#each prefs as [k, v] (k)}<dt>{k}</dt>
					<dd>{v}</dd>{/each}
				{#if data.person.until}<dt>Paused until</dt>
					<dd>{longDate(data.person.until)}</dd>{/if}
			</dl>
		</Card>
	</div>

	<Card class="s-6 m-12" title="Next Sundays">
		{#if data.upcoming.length === 0}
			<EmptyState title="Nothing on the rota yet" icon="calendar" />
		{:else}
			<ul class="list">
				{#each data.upcoming as u (u.id)}
					<li>
						<strong>{longDate(u.date)}</strong>
						<span>
							{#if u.away}Away{:else if u.jobs.length}{u.jobs}{:else if u.standby}Standby{:else if u.learning}Learning{/if}
							{#if u.note}<span class="adm-muted">, {u.note}</span>{/if}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</Card>

	<Card class="s-6 m-12" title="Recent swaps and can't-make-its">
		{#if data.swaps.length === 0}
			<EmptyState title="None recently" icon="check" />
		{:else}
			<ul class="list">
				{#each data.swaps as s, i (i)}
					<li>
						<strong>{s.date ?? ''}</strong>
						<span>
							{s.freed ?? ''}{#if s.note}<span class="adm-muted">, {s.note}</span>{/if}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</Card>
</div>

<style>
	.tile {
		display: grid;
	}
	.side {
		display: grid;
		gap: var(--gutter);
		align-content: start;
	}
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 48px;
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		border: 1px solid var(--ln);
		background: var(--card);
		color: var(--ink);
		font: inherit;
		cursor: pointer;
		transition: border-color var(--dur-1) var(--ease-out);
	}
	.chip:hover,
	.chip.on {
		border-color: var(--job);
	}
	.chip.on {
		box-shadow: inset 0 0 0 1px var(--job);
		font-weight: 700;
	}
	.dot {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--job);
	}
	.count {
		color: var(--ink2);
		font-weight: 400;
	}
	.lvl {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
		margin: 0 0 var(--s-3);
	}
	.sign {
		display: grid;
		gap: var(--s-1);
		max-width: 420px;
	}
	.sign :global(button) {
		margin-top: var(--s-2);
		justify-self: start;
	}
	.lab {
		font-weight: 600;
	}
	.facts {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--s-2) var(--s-4);
		margin: 0;
	}
	.facts dt {
		color: var(--ink2);
	}
	.facts dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.facts dd a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.list li {
		display: grid;
		gap: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.chip {
			transition: none;
		}
	}
</style>
