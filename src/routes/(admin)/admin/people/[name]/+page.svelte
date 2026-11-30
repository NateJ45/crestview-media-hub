<script lang="ts">
	// One person: details and contact at the left (fixed width from 1024px), jobs, learning and
	// Sundays at the right. Sunday steps are signed off here (Training tab, never down).
	import PersonGame from '#lib/components/game/PersonGame.svelte';
	import ThanksButton from '#lib/components/thanks/ThanksButton.svelte';
	import ThanksList from '#lib/components/thanks/ThanksList.svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import FirstSundayPlan from '#lib/components/admin/FirstSundayPlan.svelte';
	import MinorCard from '#lib/components/minors/MinorCard.svelte';
	import Under18Mark from '#lib/components/minors/Under18Mark.svelte';
	import SupervisionList from '#lib/components/minors/SupervisionList.svelte';
	import {
		Avatar,
		Badge,
		Button,
		Card,
		EmptyState,
		Field,
		JobCell,
		ListRow,
		Segmented
	} from '#lib/components/ui/index.js';
	import TrainingGlance from '#lib/components/admin/TrainingGlance.svelte';
	import PhoneTabs from '#lib/components/admin/PhoneTabs.svelte';
	import TabPanel from '#lib/components/admin/TabPanel.svelte';
	import PersonCourses from '#lib/components/courses/PersonCourses.svelte';
	import { STEP_INFO } from '#lib/training-paths.js';
	import { longDate } from '#lib/team.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const canSign = $derived(can(page.data.myRoles, 'rota.edit'));
	const guideTitle = (slug: string) =>
		data.guides.find((g) => g.slug === slug)?.title ?? 'the guide';

	// Below 1024px the page is tabs; from 1024px everything shows in two columns.
	let tab = $state('overview');
	const tabs = $derived([
		{ value: 'overview', label: 'Overview' },
		{ value: 'training', label: 'Training' },
		...(data.under18 ? [{ value: 'under18', label: 'Under 18' }] : []),
		{ value: 'history', label: 'History' }
	]);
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

<AdminHeader
	title={data.person.rota}
	lede={data.person.full}
	back={{ href: '/admin/people', label: 'Everyone' }}
	hideTabs
>
	{#snippet actions()}
		{#if data.person.email}
			<Button variant="secondary" size="sm" icon="external" href={`mailto:${data.person.email}`}>
				Email {data.person.rota}
			</Button>
		{/if}
		{#if data.thanks && data.person.rota !== page.data.rota}
			<ThanksButton
				to={[data.person.rota]}
				label="Say thanks"
				heading="Thanks for {data.person.rota}"
				who="It goes to {data.person.rota}."
			/>
		{/if}
	{/snippet}
	{#snippet meta()}
		<Avatar name={data.person.rota} size={40} />
		<Badge tone={data.person.status === 'On rota' ? 'ok' : 'neutral'}>{data.person.status}</Badge>
		{#if data.under18?.record}<Under18Mark />{/if}
	{/snippet}
</AdminHeader>

{#if form?.message}
	<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
		{form.message}
	</p>
{/if}

<PhoneTabs
	tour="person-tabs"
	name="person-tab"
	legend="Which part of {data.person.rota}'s page"
	{tabs}
	bind:value={tab}
/>

<div class="prof">
	<aside class="stack side" aria-label="About {data.person.rota}">
		<TabPanel id="overview" current={tab}>
			<Card tour="person-contact" sem="contact" title="How to reach them">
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
		</TabPanel>
		<TabPanel id="training" current={tab}>
			<TrainingGlance paths={data.paths} selected={job} onpick={(j) => (job = j)} {levelTone} />
		</TabPanel>
		<TabPanel id="overview" current={tab}>
			<Card tour="person-wishes" sem="wishes" title="What they would like">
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
		</TabPanel>
		<TabPanel id="training" current={tab}>
			{#if data.game}
				<Card title="Academy level" figure="{data.game.xp} XP">
					<PersonGame level={data.game.level} title={data.game.title} earned={data.game.earned} />
				</Card>
			{/if}
		</TabPanel>
		<TabPanel id="history" current={tab}>
			<Card sem="on-hub" title="On the hub">
				<dl class="facts">
					<dt>Last signed in</dt>
					<dd>{data.lastSignIn ? fmtAgo(data.lastSignIn) : 'Not yet'}</dd>
					<dt>Said "I'll be there"</dt>
					<dd>
						{rate}{#if data.confirm.of}, {data.confirm.yes} of {data.confirm.of} Sundays in the last
							{data.confirm.weeks} weeks{/if}
					</dd>
				</dl>
			</Card>
		</TabPanel>
	</aside>

	<div class="stack">
		<TabPanel id="under18" current={tab}>
			{#if data.under18?.record}
				<MinorCard
					person={data.person.rota}
					{...data.under18}
					editable={can(page.data.myRoles, 'minors.manage')}
				/>
			{/if}

			{#if data.under18?.flags.length}
				<Card
					sem="supervision"
					title="Check supervision"
					figure={data.under18.flags.length}
					pad="flush"
				>
					<SupervisionList flags={data.under18.flags} />
				</Card>
			{/if}
		</TabPanel>
		<TabPanel id="training" current={tab}>
			{#if data.firstSunday}
				<FirstSundayPlan
					person={data.person.rota}
					{...data.firstSunday}
					suggested={data.paths.find((p) => p.level === 'Training')?.job}
				/>
			{/if}
		</TabPanel>
		<TabPanel id="history" current={tab}>
			{#if data.thanks}
				<Card
					tour="person-thanks"
					sem="helped"
					title="Thanks sent to them"
					figure={data.thanks.length || undefined}
				>
					<ThanksList thanks={data.thanks} canArchive />
				</Card>
			{/if}
		</TabPanel>
		<TabPanel id="training" current={tab}>
			<Card
				tour="person-learning"
				sem="learning"
				title="Learning"
				figure={`${path.done} of ${path.total} steps`}
			>
				<div class="stack">
					<Segmented
						name="learn-job"
						legend="Which job"
						bind:value={job}
						options={data.paths.map((p) => ({ value: p.job, label: p.label }))}
					/>
					<p class="lvl">
						<JobCell
							job={path.tone as 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video'}
							name={path.label}
						/>
						Training tab:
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
									<form
										class="stack sign"
										method="POST"
										action="?/signOff"
										use:enhance={() => done(s.id)}
									>
										<input type="hidden" name="job" value={path.job} />
										<input type="hidden" name="step" value={s.id} />
										<Field
											type="select"
											id={`sun-${s.id}`}
											label="Which Sunday"
											name="sunday"
											required
											options={data.sundays.map((d) => ({ value: d, label: longDate(d) }))}
										/>
										<Field
											id={`note-${s.id}`}
											label="Note (optional)"
											name="note"
											maxlength={200}
										/>
										<div>
											<Button
												type="submit"
												icon="check"
												variant={s.id === path.nextId ? 'primary' : 'secondary'}
												disabled={busy === s.id}
											>
												Sign off
											</Button>
										</div>
									</form>
								{/if}
							{/if}
						{/snippet}
					</PathSteps>
				</div>
			</Card>

			<PersonCourses courses={data.courses} />
		</TabPanel>
		<TabPanel id="overview" current={tab}>
			<Card sem="next-sundays" title="Next Sundays" pad="flush">
				{#if data.upcoming.length === 0}
					<EmptyState title="Nothing on the rota yet" icon="calendar" />
				{:else}
					<ul class="ui-list">
						{#each data.upcoming as u (u.id)}
							<ListRow
								title={longDate(u.date)}
								meta="{u.away
									? 'Away'
									: u.jobs.length
										? u.jobs
										: u.standby
											? 'Standby'
											: u.learning
												? 'Learning'
												: ''}{u.note ? `, ${u.note}` : ''}"
							/>
						{/each}
					</ul>
				{/if}
			</Card>
		</TabPanel>
		<TabPanel id="under18" current={tab}>
			{#if data.under18 && !data.under18.record}
				<MinorCard
					person={data.person.rota}
					{...data.under18}
					editable={can(page.data.myRoles, 'minors.manage')}
				/>
			{/if}
		</TabPanel>
		<TabPanel id="history" current={tab}>
			<Card sem="swaps" title="Recent swaps and can't-make-its" pad="flush">
				{#if data.swaps.length === 0}
					<EmptyState title="None recently" icon="check" />
				{:else}
					<ul class="ui-list">
						{#each data.swaps as s, i (i)}
							<ListRow title={s.date ?? ''} meta="{s.freed ?? ''}{s.note ? `, ${s.note}` : ''}" />
						{/each}
					</ul>
				{/if}
			</Card>
		</TabPanel>
	</div>
</div>

<style>
	.prof {
		display: grid;
		gap: var(--gutter);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.prof {
			grid-template-columns: 340px minmax(0, 1fr);
		}
		/* The details stay in view beside the long learning list. */
		.side {
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--gutter));
			max-height: calc(100dvh - var(--rail-top, 0px) - 2 * var(--gutter));
			overflow-y: auto;
			padding: 4px;
			margin: -4px;
		}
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
	.lvl {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
		align-items: center;
		margin: 0;
	}
	.sign {
		max-width: 420px;
	}
</style>
