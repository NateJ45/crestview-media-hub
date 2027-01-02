<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	import { LEVEL_WORDS, levelOf } from '#lib/person-edit.js';
	// One person, as a record: a header with the key facts as chips and ONE primary action
	// ("Sign off the next step"), then four tabs at every width (Overview, Learning, Sundays,
	// Care). Signing off opens one sheet (which Sunday, a note); later steps are listed, never
	// formed. The tab is in the address (?tab=), so a link or a reload keeps it.
	import { rise } from '#lib/motion.js';
	import ThanksButton from '#lib/components/thanks/ThanksButton.svelte';
	import ThanksList from '#lib/components/thanks/ThanksList.svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import PathSteps from '#lib/components/training/PathSteps.svelte';
	import FirstSundayPlan from '#lib/components/admin/FirstSundayPlan.svelte';
	import MinorCard from '#lib/components/minors/MinorCard.svelte';
	import Under18Mark from '#lib/components/minors/Under18Mark.svelte';
	import SupervisionList from '#lib/components/minors/SupervisionList.svelte';
	import {
		AutoGrid,
		Avatar,
		Badge,
		Button,
		Card,
		EmptyState,
		Field,
		JobCell,
		ListRow,
		LoadProblem,
		QuickEdit,
		Segmented,
		Sheet,
		Skeleton,
		Streamed,
		Tabs,
		TrainingChip
	} from '#lib/components/ui/index.js';
	import TrainingGlance from '#lib/components/admin/TrainingGlance.svelte';
	import TeamPreview from '#lib/components/admin/TeamPreview.svelte';
	import InterestList from '#lib/components/admin/InterestList.svelte';
	import PersonCourses from '#lib/components/courses/PersonCourses.svelte';
	import { STEP_INFO } from '#lib/training-paths.js';
	import { jobTeam } from '#lib/rota-teams.js';
	import { emailSlip } from '#lib/roster-edit.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import { longDate } from '#lib/team.js';
	import { signedOffWords, signOffEffect } from '#lib/signoff-words.js';
	import { postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const canSign = $derived(can(page.data.myRoles, 'rota.edit'));
	// The one place a locked under-18's address can be changed: their side panel leaves it off.
	const canEdit = $derived(can(page.data.myRoles, 'roster.edit'));
	const first = $derived(data.person.full?.trim().split(/\s+/)[0] || data.person.rota);
	function saveEmail(v: string) {
		const was = data.person.email ?? '';
		const post = (email: string, expected_email: string) => ({
			name: data.person.rota,
			email,
			expected_email
		});
		return quickSave({
			action: '/my/team/people?/rosterPerson',
			fields: post(v, was),
			said: v ? `${first}'s email is saved.` : 'Email removed.',
			undo: post(was, v)
		});
	}
	const guideTitle = (slug: string) =>
		data.guides.find((g) => g.slug === slug)?.title ?? 'the guide';

	// Tabs: Care only when there is something to care about (first Sunday or under 18).
	const hasCare = $derived(!!data.under18 || !!data.firstSunday);
	const TAB_KEYS = ['overview', 'learning', 'sundays', 'care', 'sees'] as const;
	type TabKey = (typeof TAB_KEYS)[number];
	const tab = $derived.by<TabKey>(() => {
		const t = page.url.searchParams.get('tab') as TabKey | null;
		if (t === 'care' && !hasCare) return 'overview';
		return t && TAB_KEYS.includes(t) ? t : 'overview';
	});
	const hrefFor = (t: TabKey) => (t === 'overview' ? page.url.pathname : `?tab=${t}`);
	const careCount = $derived(
		(data.under18?.flags.length ?? 0) +
			(data.firstSunday?.plan && !data.firstSunday.plan.buddy ? 1 : 0)
	);
	const tabItems = $derived([
		{ href: hrefFor('overview'), label: 'Overview', sem: 'contact' },
		{ href: hrefFor('learning'), label: 'Learning', sem: 'learning' },
		{ href: hrefFor('sundays'), label: 'Sundays', sem: 'next-sundays' },
		...(hasCare
			? [
					{
						href: hrefFor('care'),
						label: careCount ? `Care ${careCount}` : 'Care',
						sem: 'under-18'
					}
				]
			: []),
		// The hub as this person has it: wide, so it has a tab to itself.
		{ href: hrefFor('sees'), label: 'What they see', sem: 'on-hub' }
	]);

	// `?job=` picks the job in view on arrival ("Sign someone off" on Today links here with it).
	let job = $state(untrack(() => page.url.searchParams.get('job') ?? ''));
	$effect.pre(() => {
		if (!job || !data.paths.some((p) => p.job === job))
			job = (data.paths.find((p) => p.level === 'Training') ?? data.paths[0]).job;
	});
	const path = $derived(data.paths.find((p) => p.job === job) ?? data.paths[0]);
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');

	// The one primary: the next step of the job in view, when a coordinator signs it off.
	const nextStep = $derived(path.steps.find((s) => s.id === path.nextId) ?? null);
	const nextIsSunday = $derived(
		!!nextStep && STEP_INFO[nextStep.kind].who === 'coordinator' && !nextStep.mark
	);

	// One sign-off sheet for every step: the step is chosen by the button that opens it.
	let signId = $state<string | null>(null);
	let signOpen = $state(false);
	// The newest Sunday they could have served starts chosen (the list is newest first).
	let signSunday = $state('');
	let signNote = $state('');
	const signing = $derived(path.steps.find((s) => s.id === signId) ?? null);
	const signNumber = $derived(path.steps.findIndex((s) => s.id === signId) + 1);
	function openSign(id: string) {
		signId = id;
		signSunday = data.sundays[0] ?? '';
		signNote = '';
		signOpen = true;
	}
	// The step the header's button signs off: the next step when it is a leader's, else the
	// first Sunday step not yet signed off, so the button is there whenever one is left
	// (2026-12-06: a leader should never have to hunt down the path for it).
	const signStep = $derived(
		nextIsSunday
			? nextStep
			: (path.steps.find((s) => STEP_INFO[s.kind].who === 'coordinator' && !s.mark) ?? null)
	);
	function openNext() {
		if (!signStep) return;
		if (tab !== 'learning') goto(hrefFor('learning'), { reset: false, replace: true });
		openSign(signStep.id);
	}

	// What the sheet says will happen, from the same rule the server applies (matrixAfterSignOff).
	const signEffect = $derived(
		signing
			? signOffEffect({
					person: data.person.rota,
					job: path.label,
					level: path.level,
					kind: signing.kind
				})
			: ''
	);

	// After "Sign off": a toast with Undo, which calls the page's existing ?/undo action (the
	// only way a sign-off is taken back). The Training tab is never lowered, so Undo only
	// clears the step.
	function toastSignOff(jobKey: string, stepId: string, number: number) {
		toast.show({
			message: signedOffWords(number, data.person.rota),
			tone: 'ok',
			duration: 10000,
			undo: () => postAction(`${page.url.pathname}?/undo`, { job: jobKey, step: stepId })
		});
	}

	let busy = $state<string | null>(null);
	const done = (id: string, onOk?: () => void) => {
		busy = id;
		return async ({
			update,
			result
		}: {
			update: (o?: { reset?: boolean }) => Promise<void>;
			result: { type: string };
		}) => {
			await update({ reset: false });
			if (result.type === 'success') onOk?.();
			if (result.type === 'success' && id === signId) signOpen = false;
			busy = null;
		};
	};

	const rate = $derived(
		data.confirm.of ? `${Math.round((100 * data.confirm.yes) / data.confirm.of)}%` : 'None yet'
	);
	const prefs = $derived(
		[
			['Never on', data.person.prefs.never],
			['Likes to serve with', data.person.prefs.with],
			['Rather not with', data.person.prefs.notWith],
			['Favorite job', jobName(data.person.prefs.fav)]
		].filter(([, v]) => v)
	);
	// What this leader may change stands in the first card, with the same controls as the panel on
	// People; a job of a team they do not keep is only read.
	const changes = $derived(canEdit || data.manages.length > 0);
	const otherJobs = $derived(
		data.paths.filter(
			(p) =>
				!(data.manages as readonly string[]).includes(jobTeam(p.job)) &&
				(!data.manages.length || p.level === 'Trained' || p.level === 'Training')
		)
	);
	// The list holds away days too: "Next on" is the next day they are actually down for.
	const nextOn = $derived(data.upcoming.find((u) => u.jobs.length || u.standby || u.learning));
	const upcomingMeta = (u: (typeof data.upcoming)[number]) =>
		`${
			u.away
				? `Away${data.awayWhy?.[u.id] ? `: ${data.awayWhy[u.id]}` : ''}`
				: u.jobs.length
					? u.jobs
					: u.standby
						? 'Standby'
						: u.learning
							? 'Learning'
							: ''
		}${u.note ? `, ${u.note}` : ''}`;
</script>

{#snippet markInTouch(row: { id: number })}
	<form method="POST" action="?/interestHandled" use:enhance={() => done(`i${row.id}`)}>
		<Button
			type="submit"
			name="id"
			value={row.id}
			variant="quiet"
			size="sm"
			busy={busy === `i${row.id}`}
		>
			Mark as in touch
		</Button>
	</form>
{/snippet}

<AdminHeader
	title={data.person.rota}
	lede={[data.person.full, data.person.email].filter(Boolean).join(' · ')}
	back={{ href: '/my/team/people?team=av&view=roster', label: 'Everyone' }}
	hideTabs
	noTeam
	sem={null}
>
	{#snippet actions()}
		{#if canSign && signStep}
			<span data-tour="person-signoff">
				<Button icon="check" onclick={openNext}>
					{nextIsSunday ? 'Sign off the next step' : 'Sign off a Sunday'}
				</Button>
			</span>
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
		<Badge tone={data.person.status === 'On rota' ? 'ok' : 'neutral'}>
			{data.person.status === 'On rota' ? 'On the schedule' : 'Not on the schedule'}
		</Badge>
		{#if data.under18?.record}<Under18Mark />{/if}
	{/snippet}
</AdminHeader>

{#if form?.message}
	<p
		class={form.ok ? 'adm-saved' : 'adm-problem'}
		role={form.ok ? 'status' : 'alert'}
		in:rise={{ duration: 160, y: 4 }}
	>
		{form.message}
	</p>
{/if}

<Tabs
	items={tabItems}
	current={hrefFor(tab)}
	label="Parts of {data.person.rota}'s record"
	tour="person-tabs"
	stay
/>

{#if tab === 'overview'}
	<!-- As many columns as fit (one on a phone, two, three on very wide screens), the cards
	     packed down them so a short card leaves no hole beside a tall one. -->
	<div style:margin-top="var(--gutter)">
		<AutoGrid min="20rem" gap="var(--gutter)" pack>
			{#if changes}
				<Card sem="learning" title="Jobs and schedule">
					{#await import('#lib/components/profile/LeaderGlance.svelte')}
						<Skeleton variant="rows" lines={6} delay={0} label="Getting their jobs" />
					{:then { default: LeaderGlance }}
						<LeaderGlance
							rota={data.person.rota}
							name={data.person.full || data.person.rota}
							fullProfile={false}
							controls
						/>
					{:catch}
						<LoadProblem words="Their jobs did not load." retry={() => location.reload()} />
					{/await}
				</Card>
			{/if}
			<Card tour="person-contact" sem="contact" title="How to reach them">
				<dl class="facts">
					<dt>Email</dt>
					<dd>
						{#if canEdit}
							<div class="reach">
								<QuickEdit
									type="email"
									value={data.person.email ?? ''}
									label="{first}'s email"
									empty="Add an email"
									clearable
									check={emailSlip}
									onsave={saveEmail}
								/>
								{#if data.person.email}
									<a class="tap-hit" href="mailto:{data.person.email}">Write to {first}</a>
								{/if}
							</div>
						{:else if data.person.email}
							<a class="tap-hit" href="mailto:{data.person.email}">
								{data.person.email.split('@')[0]}<wbr />@{data.person.email.split('@')[1] ?? ''}
							</a>
						{:else}None yet{/if}
					</dd>
					{#if data.person.best}<dt>Best way</dt>
						<dd>{data.person.best}</dd>{/if}
				</dl>
			</Card>
			{#if !canEdit || prefs.length}
				<Card tour="person-wishes" sem="wishes" title="What they would like">
					<dl class="facts">
						{#if !canEdit}
							<dt>Services</dt>
							<dd>{data.person.services || 'Either'}</dd>
							<dt>Most a month</dt>
							<dd>{data.person.maxPerMonth || 'No limit'}</dd>
							{#if data.person.until}<dt>Last Sunday</dt>
								<dd>{longDate(data.person.until)}</dd>{/if}
						{/if}
						{#each prefs as [k, v] (k)}<dt>{k}</dt>
							<dd>{v}</dd>{/each}
					</dl>
				</Card>
			{/if}
			{#if data.mailProblem}
				<div id="email">
					<Card sem="emails" title="Email address">
						<p>
							{data.mailProblem.kind === 'complained'
								? 'They marked an email from the hub as spam, so nothing they can switch off is being sent. Sign-in codes still go.'
								: "The last email to this address bounced, so it isn't reaching them."}
							Check the address, then mark it fixed. Saving a new one clears this by itself.
						</p>
						<form method="POST" action="?/mailFixed" use:enhance={() => done('mail-fixed')}>
							<Button type="submit" size="sm" busy={busy === 'mail-fixed'}>Fixed</Button>
						</form>
					</Card>
				</div>
			{/if}
			{#if data.interests.length}
				<!-- "I'm interested" on an invitation on their home. Nothing was emailed: it waits here
				     and in Needs you until someone has been in touch. -->
				<div id="interests">
					<Card sem="wishes" title="Would like to try">
						<InterestList
							items={data.interests.map((it) => ({
								id: it.id,
								name: it.name,
								meta: it.handled ? `Asked ${fmtAgo(it.at)}, in touch` : `Asked ${fmtAgo(it.at)}`,
								handled: !!it.handled
							}))}
							action={can(page.data.myRoles, 'rota.read') ? markInTouch : undefined}
						/>
					</Card>
				</div>
			{/if}
			<Card sem="on-hub" title="On the hub">
				<dl class="facts">
					<dt>Last signed in</dt>
					<dd>{data.lastSignIn ? fmtAgo(data.lastSignIn) : 'Not yet'}</dd>
					<dt>Said "I'll be there"</dt>
					<dd>
						{rate}{#if data.confirm.of}, {data.confirm.yes} of {data.confirm.of} Sundays in the last
							{data.confirm.weeks} weeks{/if}
					</dd>
					<dt>Next on</dt>
					<dd>
						{#if nextOn}<a class="tap-hit" href={hrefFor('sundays')} data-sveltekit-reset="false">
								{longDate(nextOn.date)}
							</a>{:else}Nothing on the schedule yet{/if}
					</dd>
				</dl>
			</Card>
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
			{#if otherJobs.length}
				<Card sem="learning" title={data.manages.length ? 'Other jobs' : 'Jobs'}>
					<ul class="ui-list">
						{#each otherJobs as p (p.job)}
							{@const lv =
								p.level === 'Trained' ? 'trained' : p.level === 'Training' ? 'learning' : 'none'}
							<ListRow title={p.label} meta={p.total ? `${p.done} of ${p.total} steps` : ''}>
								{#snippet trailing()}
									<TrainingChip level={lv} />
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				</Card>
			{/if}
			<Card sem="next-sundays" title="Next Sundays">
				{#if data.upcoming.length === 0}
					<EmptyState compact title="Nothing on the schedule yet" icon="calendar" />
				{:else}
					<ul class="ui-list">
						{#each data.upcoming.slice(0, 3) as u (u.id)}
							<ListRow title={longDate(u.date)} meta={upcomingMeta(u)} />
						{/each}
					</ul>
				{/if}
			</Card>
		</AutoGrid>
	</div>
{:else if tab === 'learning'}
	<div class="rec side">
		<div class="stack glance">
			<TrainingGlance paths={data.paths} selected={job} onpick={(j) => (job = j)} {levelTone} />
		</div>
		<div class="stack">
			<Card
				tour="person-learning"
				sem="learning"
				title="Learning"
				figure={`${path.done} of ${path.total} steps`}
			>
				<div class="stack">
					<div class="jobpick">
						<Segmented
							name="learn-job"
							legend="Which job"
							bind:value={job}
							options={data.paths.map((p) => ({ value: p.job, label: p.label }))}
						/>
					</div>
					<p class="lvl">
						<JobCell
							job={path.tone as 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video'}
							name={path.label}
						/>
						<Badge tone={levelTone(path.level)}>{LEVEL_WORDS[levelOf(path.level)]}</Badge>
					</p>
					<PathSteps steps={path.steps} nextId={path.nextId} tone={path.tone} {guideTitle}>
						{#snippet action(s)}
							{#if canSign && STEP_INFO[s.kind].who === 'coordinator'}
								{#if s.mark}
									<form method="POST" action="?/undo" use:enhance={() => done(s.id)}>
										<input type="hidden" name="job" value={path.job} />
										<input type="hidden" name="step" value={s.id} />
										<Button type="submit" variant="quiet" size="sm" busy={busy === s.id}>
											Take the sign-off back
										</Button>
									</form>
								{:else}
									<Button
										type="button"
										icon="check"
										size="sm"
										variant={s.id === path.nextId ? 'primary' : 'quiet'}
										onclick={() => openSign(s.id)}
									>
										Sign off<span class="visually-hidden">: {s.title}</span>
									</Button>
								{/if}
							{/if}
						{/snippet}
					</PathSteps>
				</div>
			</Card>
			<PersonCourses courses={data.courses} />
		</div>
	</div>
{:else if tab === 'sundays'}
	<div class="rec">
		<Card
			sem="next-sundays"
			title="Next Sundays"
			figure={data.upcoming.length || undefined}
			pad="flush"
		>
			{#if data.upcoming.length === 0}
				<EmptyState title="Nothing on the schedule yet" icon="calendar" />
			{:else}
				<ul class="ui-list">
					{#each data.upcoming as u (u.id)}
						<ListRow title={longDate(u.date)} meta={upcomingMeta(u)} />
					{/each}
				</ul>
			{/if}
		</Card>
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
	</div>
{:else if tab === 'sees'}
	<div style:margin-top="var(--gutter)">
		<Card title="What {data.person.rota} sees" sem="on-hub">
			<!-- Streams in after the page (docs/PERFORMANCE.md "Streaming, 2026-12-04"). -->
			{#key data.person.rota}
				<Streamed value={data.side} label="Loading what they see">
					{#snippet children(side)}
						{#if side.view.ok}
							<TeamPreview name={side.view.name} preview={side.view.preview} teams={side.teams} />
						{:else}
							<p class="adm-muted">
								{side.view.name} cannot sign in right now{side.view.reason === 'no-email'
									? ': there is no email address for them.'
									: '.'}
							</p>
						{/if}
					{/snippet}
				</Streamed>
			{/key}
		</Card>
	</div>
{:else if tab === 'care'}
	<div class="rec">
		{#if data.firstSunday}
			<div class="stack">
				<FirstSundayPlan
					person={data.person.rota}
					{...data.firstSunday}
					suggested={data.paths.find((p) => p.level === 'Training')?.job}
				/>
			</div>
		{/if}
		{#if data.under18}
			<div class="stack" class:wide={!data.firstSunday}>
				<MinorCard
					person={data.person.rota}
					{...data.under18}
					editable={can(page.data.myRoles, 'minors.manage')}
				/>
				{#if data.under18.flags.length}
					<Card
						sem="supervision"
						title="Check supervision"
						figure={data.under18.flags.length}
						pad="flush"
					>
						<SupervisionList flags={data.under18.flags} />
					</Card>
				{/if}
			</div>
		{/if}
	</div>
{/if}

<Sheet bind:open={signOpen} title="Sign off a Sunday step" dirty={signNote.trim() !== ''}>
	{#if signing}
		<form
			id="signoff-form"
			class="stack"
			method="POST"
			action="?/signOff"
			use:enhance={() => {
				const [jobKey, stepId, number] = [path.job, signing.id, signNumber];
				return done(signing.id, () => toastSignOff(jobKey, stepId, number));
			}}
		>
			<input type="hidden" name="job" value={path.job} />
			<input type="hidden" name="step" value={signing.id} />
			<div class="what">
				<JobCell
					job={path.tone as 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video'}
					name={path.label}
				/>
				<p>
					<strong>Step {signNumber}: {signing.title}</strong><br />
					<span class="adm-muted">for {data.person.rota}</span>
				</p>
			</div>
			<Field
				type="select"
				id="sign-sunday"
				label="Which Sunday it happened"
				bind:value={signSunday}
				name="sunday"
				required
				options={data.sundays.map((d) => ({ value: d, label: longDate(d) }))}
			/>
			<Field
				id="sign-note"
				label="Note"
				name="note"
				maxlength={200}
				optional
				bind:value={signNote}
			/>
			<p class="adm-muted">{signEffect}</p>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="signoff-form" icon="check" busy={busy === signId}>Sign off</Button>
		<Button type="button" variant="secondary" onclick={() => (signOpen = false)}>Not now</Button>
	{/snippet}
</Sheet>

<style>
	/* Two even columns from 1024px; the Learning tab's left column is the narrow glance. */
	.rec {
		display: grid;
		gap: var(--gutter);
		align-items: start;
		margin-top: var(--gutter);
	}
	.rec > :global(*) {
		min-width: 0;
	}
	/* One column: the path and its sign-offs lead, the glance across jobs follows. */
	@media (max-width: 1023.98px) {
		.glance {
			order: 1;
		}
	}
	@media (min-width: 1024px) {
		.rec {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.rec.side {
			grid-template-columns: 340px minmax(0, 1fr);
		}
		.wide:only-child {
			grid-column: 1 / -1;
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
	.reach {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
	}
	.lvl {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
		align-items: center;
		margin: 0;
	}
	/* Six jobs never squeeze: the picker scrolls sideways inside itself on a phone. */
	.jobpick {
		max-width: 100%;
		overflow-x: auto;
	}
	.what {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
	}
	.what p {
		margin: 0;
	}
</style>
