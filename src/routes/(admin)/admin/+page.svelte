<script lang="ts">
	// Coordinator overview (Dashboard template): greeting, a KPI strip, then the lead card
	// (every gap with the people who could fill it; when there are none, the chart leads),
	// one chart of jobs filled per Sunday with coverage by job, then new enquiries, recent
	// changes, hub sign-ins and training.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { SLOT_INFO } from '#lib/admin-info.js';
	import { joinFormUrl } from '#lib/content/involved.js';
	import { reveal, vtName } from '#lib/motion.js';
	import {
		Badge,
		BarChart,
		Button,
		Card,
		EmptyState,
		ListRow,
		KpiStrip,
		Meter,
		ProgressBar,
		StatusMark
	} from '#lib/components/ui/index.js';
	import AdminHeader from './AdminHeader.svelte';
	import { dateParts, fmtAgo, fmtDay } from './format.js';
	import type { PageProps } from './$types';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam';

	let { data }: PageProps = $props();

	let hello = $state('Hello');
	onMount(() => {
		const h = new Date().getHours();
		hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
	});
	const now = Date.now();

	const hasGaps = $derived(data.weeks.length > 0);
	// The one chart: jobs filled on each Sunday, with the open ones stacked on top.
	const filledBars = $derived(
		data.weekStats.map((w) => {
			const p = dateParts(w.date);
			return {
				label: p.day,
				sub: p.month,
				long: fmtDay(w.date),
				value: w.filled,
				over: w.open,
				text: hasGaps ? undefined : `${w.filled}/${w.needed}`
			};
		})
	);
	const needed = $derived(data.jobStats.reduce((n, j) => n + j.needed, 0));
	const filled = $derived(data.jobStats.reduce((n, j) => n + j.filled, 0));
	const filledPct = $derived(needed ? Math.round((filled / needed) * 100) : 100);
	const worst = $derived(
		data.weekStats.reduce<(typeof data.weekStats)[number] | null>(
			(a, w) => (w.open > (a?.open ?? 0) ? w : a),
			null
		)
	);
	const trainMax = $derived(
		Math.max(data.onRotaCount, ...data.trainStats.map((t) => t.trained + t.learning))
	);
	const trainedHint = $derived(data.trainStats.map((t) => `${t.job} ${t.trained}`).join(', '));
	// The changes log: an empty job cell means someone is needed; an empty note is just empty.
	const isNote = (job: string) => /note|standby|learning|away/i.test(job);
	const shownValue = (v: string, job: string) => (v ? v : isNote(job) ? 'blank' : 'Needed');
	// Live rows carry the Sunday as a timestamp ("2027-01-10T12:00:00.000Z").
	const logDay = (d: string) => fmtDay(/^\d{4}-\d{2}-\d{2}T/.test(d) ? d.slice(0, 10) : d);

	let busy = $state<Record<string, boolean>>({});
	// The real joining step is the Google Form; coordinators paste its link into their own
	// email or text. Nothing is sent from here.
	let copied = $state(false);
	async function copyJoin() {
		try {
			await navigator.clipboard.writeText(joinFormUrl);
			copied = true;
			setTimeout(() => (copied = false), 4000);
		} catch {
			window.prompt('Copy the join form link', joinFormUrl);
		}
	}
</script>

{#snippet chartCard(cls: string, tall: boolean)}
	<Card
		class={cls}
		title="Jobs filled each Sunday"
		figure="{filledPct}% filled"
		figureTone={filledPct === 100 ? 'ok' : 'default'}
		link={tall ? { href: '/admin/schedule', label: 'Schedule' } : undefined}
	>
		{#if filledBars.length === 0}
			<EmptyState title="No Sundays in the rota copy yet" icon="calendar">
				They show up here after the next sync from the Sheet.
			</EmptyState>
		{:else}
			<BarChart
				data={filledBars}
				caption="Jobs filled and still open on each Sunday in the next eight weeks"
				unit={['job filled', 'jobs filled']}
				overUnit={['still open', 'still open']}
				color="var(--sky)"
				solid
				height={tall ? 240 : 170}
			/>
			<p class="note">
				{#if worst}
					<span class="key">
						<span class="sw" aria-hidden="true"></span>Striped means still open.
					</span>
					Most on {fmtDay(worst.date)}: {worst.open} of {worst.needed}.
				{:else}
					Every job is filled for the next eight weeks.
				{/if}
			</p>
		{/if}
	</Card>
{/snippet}

{#snippet coverageCard(cls: string)}
	<Card class={cls} title="Coverage by job" figure="{filled} of {needed}">
		<div class="bars">
			{#each data.jobStats as j (j.job)}
				<ProgressBar
					value={j.filled}
					max={j.needed}
					label={j.job}
					unit="filled"
					tone={j.tone}
					status={j.filled >= j.needed ? 'Full' : `${j.needed - j.filled} open`}
					statusTone={j.filled >= j.needed ? 'ok' : 'warn'}
				/>
			{/each}
		</div>
	</Card>
{/snippet}

<AdminHeader title="{hello}, {data.rota}">
	{#snippet actions()}
		<Button href="/admin/schedule" icon="calendar">Open the Schedule</Button>
	{/snippet}
</AdminHeader>

<div class="dash">
	<!-- KPI strip: one band of headline numbers -->
	<KpiStrip
		label="This rota at a glance"
		items={[
			{
				label: 'Open slots',
				value: data.openCount,
				tone: data.openCount > 0 ? 'warn' : 'ok',
				hint:
					data.openCount > 0
						? `Next 8 weeks, on ${data.weeks.length} ${data.weeks.length === 1 ? 'Sunday' : 'Sundays'}`
						: 'All filled for 8 weeks',
				href: '/admin/schedule'
			},
			{
				label: 'People on the rota',
				value: data.onRotaCount,
				tone: 'sky',
				hint: 'From the Roster tab',
				href: '/admin/roster'
			},
			{
				label: 'Signed in this month',
				value: data.signedInThisMonth,
				tone: 'ok',
				hint: `${data.signedIn} ${data.signedIn === 1 ? 'person has' : 'people have'} ever signed in`
			},
			{
				label: 'Trained on a job',
				value: data.trainedCount,
				hint: trainedHint,
				href: '/admin/training'
			}
		]}
	/>

	{#if hasGaps}
		<!-- The lead: every gap with the people who could fill it -->
		<Card
			class="s-8 m-12 lead"
			title="Gaps to fill"
			titleId="gaps"
			figure="{data.openCount} open"
			figureTone="warn"
			link={{ href: '/admin/schedule', label: 'Schedule' }}
			pad="flush"
		>
			<p class="lede">
				Names are people trained on that job, free that Sunday and happy with that service, the
				standby first. People still learning come after, marked "with someone beside". Ask them,
				then pick their name in the Schedule.
			</p>
			<ol class="weeks" aria-labelledby="gaps">
				{#each data.weeks as w, i (w.date)}
					{@const d = dateParts(w.date)}
					<li class="week" class:soonest={i === 0} use:reveal={{ index: i }}>
						<span
							class="adm-date warn"
							style:view-transition-name={vtName('week', w.date)}
							aria-hidden="true"
						>
							<small>{d.month}</small><strong>{d.day}</strong>
						</span>
						<div class="week-body">
							<div class="week-head">
								<h3>{fmtDay(w.date)}</h3>
								{#if i === 0}<Badge tone="warn" dot>Soonest</Badge>{/if}
								{#if w.slots.some((s) => s.special)}<Badge tone="info">Special service</Badge>{/if}
								<span class="adm-meta">
									{w.slots.length}
									{w.slots.length === 1 ? 'gap' : 'gaps'}
								</span>
							</div>
							<ul class="gaps">
								{#each w.slots as s (`${s.id}:${s.slot}`)}
									{@const info = SLOT_INFO[s.slot]}
									<li class="gap">
										<span class="what">
											<Badge tone={info.tone as Tone} dot>{info.job}</Badge>
											<Badge tone={info.service === 'Traditional' ? 'svcT' : 'svcC'}>
												{info.service}
											</Badge>
										</span>
										{#if s.candidates.length === 0}
											<span class="none">
												Nobody free and trained. Ask around, or train someone.
											</span>
										{:else}
											<span class="who">
												<span class="could">Could fill</span>
												{#each s.candidates as c (c.name)}
													<span class="cand" class:first={c.standby}>
														{c.name}{#if c.standby}<span class="tag">
																standby
															</span>{:else if c.backup}<span class="tag">
																backup
															</span>{/if}{#if c.beside}<span class="tag">
																with someone beside
															</span>{/if}
													</span>
												{/each}
											</span>
										{/if}
									</li>
								{/each}
							</ul>
						</div>
						<a class="fill" class:main={i === 0} href="/admin/schedule#week-{w.date}">
							Fill<span class="visually-hidden"> {fmtDay(w.date)} in the Schedule</span>
						</a>
					</li>
				{/each}
			</ol>
		</Card>
		<div class="dash-col s-4 m-12">
			{@render chartCard('', false)}
			{@render coverageCard('')}
		</div>
	{:else}
		{@render chartCard('s-8 m-12', true)}
		{@render coverageCard('s-4 m-12')}
	{/if}

	<!-- Who has said "I'll be there" for the next service day. Read-only: nothing is sent. -->
	<Card
		class="s-12"
		title="Who has confirmed"
		titleId="conf"
		figure={data.confirmCard.date
			? `${data.confirmCard.confirmed.length} of ${data.confirmCard.total} confirmed`
			: undefined}
		figureTone={data.confirmCard.total > 0 && data.confirmCard.notYet.length === 0
			? 'ok'
			: 'default'}
		link={{ href: '/admin/schedule', label: 'Schedule' }}
	>
		{#if !data.confirmCard.date}
			<p class="quiet">No Sundays in the rota copy yet.</p>
		{:else}
			<p class="quiet conf-date">
				{fmtDay(data.confirmCard.date)}. People say "I'll be there" on My Sundays.
			</p>
			<div class="conf-cols" aria-labelledby="conf">
				<section class="conf-col lead-col" aria-labelledby="conf-not">
					<h3 id="conf-not">
						Not yet <span class="adm-meta">{data.confirmCard.notYet.length}</span>
					</h3>
					{#each data.confirmCard.notYet as p (p.person)}
						<p class="conf-row">
							<StatusMark tone="neutral">{p.person}</StatusMark>
							{#each p.slots as k (k)}
								<Badge tone={SLOT_INFO[k].tone as Tone}>{SLOT_INFO[k].job}</Badge>
							{/each}
						</p>
					{:else}
						<p class="quiet">
							{data.confirmCard.total ? 'Everyone has answered.' : 'Nobody has a job that day yet.'}
						</p>
					{/each}
				</section>
				<section class="conf-col" aria-labelledby="conf-yes">
					<h3 id="conf-yes">
						Confirmed <span class="adm-meta">{data.confirmCard.confirmed.length}</span>
					</h3>
					{#each data.confirmCard.confirmed as p (p.person)}
						<p class="conf-row">
							<StatusMark>{p.person}</StatusMark>
							{#each p.slots as k (k)}
								<Badge tone={SLOT_INFO[k].tone as Tone}>{SLOT_INFO[k].job}</Badge>
							{/each}
						</p>
					{:else}
						<p class="quiet">Nobody yet.</p>
					{/each}
				</section>
				<section class="conf-col" aria-labelledby="conf-cant">
					<h3 id="conf-cant">
						Can't make it <span class="adm-meta">{data.confirmCard.cant.length}</span>
					</h3>
					{#each data.confirmCard.cant as p (p.person + p.slot)}
						<p class="conf-row">
							<StatusMark tone="bad">{p.person}</StatusMark>
							<Badge tone={SLOT_INFO[p.slot].tone as Tone}>{SLOT_INFO[p.slot].job}</Badge>
						</p>
					{:else}
						<p class="quiet">Nobody has said so.</p>
					{/each}
				</section>
			</div>
		{/if}
	</Card>

	<!-- Row: people who asked to try a Sunday, and what changed lately -->
	<Card
		class="s-6 m-12"
		title="New enquiries"
		titleId="enq"
		figure={data.enquiries.length ? `${data.enquiries.length} to answer` : 'none waiting'}
		figureTone={data.enquiries.length ? 'warn' : 'default'}
		pad="flush"
	>
		{#if data.enquiries.length === 0}
			<p class="pad quiet">
				When someone fills in "Try a Sunday" on the public pages, they show up here.
			</p>
		{:else}
			<ul class="ui-list" aria-labelledby="enq">
				{#each data.enquiries as e (e.id)}
					<ListRow
						title={e.name}
						meta="{e.job}. {e.contact}{e.when ? `. ${fmtAgo(e.when, now)}` : ''}"
					>
						{#snippet status()}
							{#if e.emailed === 'sent'}
								<Badge tone="ok" dot>Coordinators emailed</Badge>
							{:else if e.emailed === 'failed'}
								<Badge tone="warn" dot>Email not sent</Badge>
							{/if}
						{/snippet}
						{#snippet leading()}
							<span class="adm-avatar" aria-hidden="true">{e.name.slice(0, 1).toUpperCase()}</span>
						{/snippet}
						{#snippet trailing()}
							<form
								method="POST"
								action="?/enquiryDone"
								use:enhance={() => {
									busy[e.id] = true;
									return async ({ update }) => {
										await update();
										busy[e.id] = false;
									};
								}}
							>
								<input type="hidden" name="id" value={e.id} />
								<button
									class="adm-btn"
									disabled={busy[e.id]}
									aria-label="Mark {e.name} as answered"
								>
									{busy[e.id] ? 'Saving' : 'Answered'}
								</button>
							</form>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
			<div class="foot-note">
				<p>
					Get in touch yourself, and send them the join form after their trial Sunday. The hub
					emails the three coordinators about each new enquiry, never the person who asked.
				</p>
				<button type="button" class="adm-btn" onclick={copyJoin}>
					{copied ? 'Link copied' : 'Copy the join form link'}
				</button>
				<span class="visually-hidden" role="status">{copied ? 'Join form link copied' : ''}</span>
			</div>
		{/if}
	</Card>

	<Card
		class="s-6 m-12"
		title="Recent changes"
		figure={data.changes.length ? undefined : 'none yet'}
		link={{ href: '/admin/logs', label: 'All logs' }}
		pad="flush"
	>
		{#if data.changes.length === 0}
			<p class="pad quiet">Changes to the Schedule show up here as they happen.</p>
		{:else}
			<ul class="ui-list">
				{#each data.changes.slice(0, 5) as c, i (i)}
					<ListRow
						title="{c.job || 'A job'}, {logDay(c.date ?? '')}"
						meta="{shownValue(c.was, c.job ?? '')} to {shownValue(c.now, c.job ?? '')}{c.by
							? `, by ${c.by}`
							: ''}{c.when ? `. ${fmtAgo(c.when, now)}` : ''}"
					/>
				{/each}
			</ul>
		{/if}
	</Card>

	<!-- Row: who is using the hub, and who can do what -->
	<Card
		class="s-6 m-12"
		title="Hub sign-ins"
		titleId="who"
		figure="{data.signedInThisMonth} this month"
		pad="flush"
	>
		<div class="signin">
			<Meter
				value={Math.min(data.signedIn, data.onRotaCount)}
				max={Math.max(1, data.onRotaCount)}
				label="People on the rota who have signed in"
				unit="signed in"
				size={124}
			/>
			<p class="signin-text">
				<strong>
					{data.signedIn} of {data.onRotaCount}
					{data.onRotaCount === 1 ? 'person has' : 'people have'} signed in
				</strong>
				<span class="quiet">People sign in with the email on their Roster row.</span>
			</p>
		</div>
		{#if data.signIns.length > 0}
			<ul class="ui-list top-line" aria-labelledby="who">
				{#each data.signIns.slice(0, 4) as s (s.rota)}
					<ListRow title={s.rota} meta={fmtAgo(s.lastSeen, now)}>
						{#snippet leading()}
							<span class="adm-avatar" aria-hidden="true">{s.rota.slice(0, 1)}</span>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{/if}
	</Card>

	<Card
		class="s-6 m-12"
		title="Training by job"
		figure="{data.trainedCount} trained"
		link={{ href: '/admin/training', label: 'Training' }}
	>
		<div class="bars">
			{#each data.trainStats as t (t.job)}
				<div class="train">
					<ProgressBar
						value={t.trained}
						max={trainMax}
						label={t.job}
						unit="trained"
						tone={t.tone}
					/>
					{#if t.learning > 0}<span class="sub">and {t.learning} learning</span>{/if}
				</div>
			{/each}
		</div>
	</Card>
</div>

<style>
	.conf-date {
		margin: 0 0 var(--s-4);
	}
	.conf-cols {
		display: grid;
		gap: var(--s-5) var(--s-6);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
	}
	.conf-col h3 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-md);
	}
	.lead-col h3 {
		font-size: var(--t-lg);
	}
	.conf-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--tap);
		margin: 0;
	}
	.conf-row :global(.mark) {
		font-size: var(--t-base);
	}
	.pad {
		padding: var(--s-5);
	}
	.quiet,
	.note {
		color: var(--ink2);
	}
	.note {
		font-size: var(--t-base);
		margin-top: auto;
	}
	.key {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		margin-right: var(--s-1);
	}
	.sw {
		width: 16px;
		height: 16px;
		border-radius: 4px;
		background: repeating-linear-gradient(
			135deg,
			var(--warn) 0 4px,
			color-mix(in srgb, var(--warn) 30%, var(--sf)) 4px 8px
		);
	}
	.lede {
		color: var(--ink2);
		padding: var(--s-4) var(--s-5) var(--s-2);
	}
	.foot-note {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-5) var(--s-4);
		border-top: 1px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.bars {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.train {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink3);
	}

	/* Hub sign-ins: the share as a ring beside the words, then the latest few. */
	.signin {
		display: flex;
		align-items: center;
		gap: var(--s-5);
		padding: var(--s-5);
	}
	.signin-text {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
	}
	.signin-text strong {
		font-size: var(--t-md);
		line-height: 1.3;
	}
	.top-line {
		border-top: 1px solid var(--ln);
	}
	@media (max-width: 359px) {
		.signin {
			flex-direction: column;
			align-items: flex-start;
		}
	}

	/* Every gap */
	.weeks {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.week {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-3) var(--s-4);
		align-items: start;
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	/* The soonest gap carries the weight: a warm band and the filled button. */
	.week.soonest {
		background: color-mix(in srgb, var(--warnbg) 55%, var(--sf));
		box-shadow: inset 4px 0 0 var(--warn);
	}
	.week-body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.week-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-height: 56px;
	}
	.week-head h3 {
		font-size: var(--t-md);
		line-height: 1.3;
	}
	.gaps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.gap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.what {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.who {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.could {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.cand {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: 32px;
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink);
	}
	.soonest .cand {
		background: var(--sf);
	}
	.cand.first {
		background: var(--skybg);
	}
	.tag {
		color: var(--ink3);
		font-weight: 500;
	}
	.none {
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.fill {
		grid-column: 2;
		justify-self: start;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		border: 2px solid var(--ln2);
		background: var(--sf);
		color: var(--acc);
		font-weight: 700;
		font-size: var(--t-sm);
		text-decoration: none;
		transition:
			border-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.fill.main {
		min-height: 52px;
		padding: 0 var(--s-5);
		border-color: var(--acc);
		background: var(--acc);
		color: var(--sf);
		font-size: var(--t-base);
	}
	@media (hover: hover) {
		.fill:hover {
			border-color: var(--acc);
		}
	}
	.fill:active {
		transform: scale(0.97);
	}
	.fill:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (min-width: 640px) {
		.week {
			grid-template-columns: auto minmax(0, 1fr) auto;
		}
		.fill {
			grid-column: 3;
			grid-row: 1;
			align-self: center;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			transition: none;
		}
		.fill:active {
			transform: none;
		}
	}
</style>
