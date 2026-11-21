<script lang="ts">
	// Coordinator overview (Dashboard template): greeting, a KPI strip, then a 12-column
	// grid of cards: open slots by week, who could fill the next gap, coverage and training
	// by job, the full list of gaps, recent changes and who has signed in.
	import { onMount } from 'svelte';
	import { SLOT_INFO } from '#lib/admin-info.js';
	import { reveal, vtName } from '#lib/motion.js';
	import {
		AreaChart,
		Badge,
		BarChart,
		Button,
		Card,
		EmptyState,
		ListRow,
		KpiStrip,
		ProgressBar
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

	const point = (date: string) => {
		const p = dateParts(date);
		return { label: p.day, sub: p.month, long: fmtDay(date) };
	};
	const openBars = $derived(data.weekStats.map((w) => ({ ...point(w.date), value: w.open })));
	const filledLine = $derived(
		data.weekStats.map((w) => ({
			...point(w.date),
			value: w.needed ? Math.round((w.filled / w.needed) * 100) : 100
		}))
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
	const nextGap = $derived(data.weeks[0] ?? null);
	const trainMax = $derived(
		Math.max(data.onRotaCount, ...data.trainStats.map((t) => t.trained + t.learning))
	);
	const trainedHint = $derived(data.trainStats.map((t) => `${t.job} ${t.trained}`).join(', '));
	// The changes log: an empty job cell means someone is needed; an empty note is just empty.
	const isNote = (job: string) => /note|standby|learning|away/i.test(job);
	const shownValue = (v: string, job: string) => (v ? v : isNote(job) ? 'blank' : 'Needed');
	// Live rows carry the Sunday as a timestamp ("2027-01-10T12:00:00.000Z").
	const logDay = (d: string) => fmtDay(/^\d{4}-\d{2}-\d{2}T/.test(d) ? d.slice(0, 10) : d);
</script>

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

	<!-- Row: open slots by week, and the next gap -->
	<Card
		class="s-8 m-12"
		title="Open slots by week"
		figure="{data.openCount} open"
		figureTone={data.openCount > 0 ? 'warn' : 'ok'}
		link={{ href: '/admin/schedule', label: 'Open the Schedule' }}
	>
		{#if openBars.length === 0}
			<EmptyState title="No Sundays in the rota copy yet" icon="calendar">
				They show up here after the next sync from the Sheet.
			</EmptyState>
		{:else}
			<BarChart
				data={openBars}
				caption="Open slots on each Sunday in the next eight weeks"
				unit={['open slot', 'open slots']}
				color="var(--warn)"
				current={0}
				height={220}
			/>
			<p class="note">
				{#if worst}
					Most gaps on {worst.date ? fmtDay(worst.date) : ''}: {worst.open} of {worst.needed} jobs still
					need someone.
				{:else}
					Every job is filled for the next eight weeks.
				{/if}
			</p>
		{/if}
	</Card>

	<Card
		class="s-4 m-12"
		title="Who could fill the next gap"
		figure={nextGap ? fmtDay(nextGap.date) : undefined}
		pad="flush"
	>
		{#if !nextGap}
			<div class="pad">
				<EmptyState title="No gaps to fill" icon="check">
					New gaps show up here the moment someone says they can't make it.
				</EmptyState>
			</div>
		{:else}
			<ul class="next-list">
				{#each nextGap.slots as s (`${s.id}:${s.slot}`)}
					{@const info = SLOT_INFO[s.slot]}
					<li>
						<span class="what">
							<Badge tone={info.tone as Tone} dot>{info.job}</Badge>
							<Badge tone={info.service === 'Traditional' ? 'svcT' : 'svcC'}>{info.service}</Badge>
						</span>
						{#if s.candidates.length === 0}
							<span class="none">Nobody free and trained. Ask around, or train someone.</span>
						{:else}
							<ul class="people">
								{#each s.candidates.slice(0, 4) as c (c.name)}
									<li class="person">
										<span class="av" class:first={c.standby} aria-hidden="true">
											{c.name.slice(0, 1)}
										</span>
										<span class="p-name">{c.name}</span>
										<span class="p-why">
											{c.standby ? 'Standby, ask first' : c.backup ? 'Backup' : 'Trained and free'}
										</span>
									</li>
								{/each}
							</ul>
							{#if s.candidates.length > 4}<span class="more">
									and {s.candidates.length - 4} more in the Schedule
								</span>{/if}
						{/if}
					</li>
				{/each}
			</ul>
			<div class="foot">
				<p class="note">Ask them first, then pick their name in the Schedule and press Save.</p>
				<Button
					variant="secondary"
					href="/admin/schedule#week-{nextGap.date}"
					iconEnd="arrow-right"
					full
				>
					Fill {fmtDay(nextGap.date)}
				</Button>
			</div>
		{/if}
	</Card>

	<!-- Row: coverage by job, filled week by week, training by job -->
	<Card
		class="s-4 m-6"
		title="Coverage by job"
		figure="{filledPct}% filled"
		figureTone={filledPct === 100 ? 'ok' : 'default'}
	>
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
		<p class="note">Every job needed in the next eight weeks, both services together.</p>
	</Card>

	<Card class="s-4 m-6" title="Filled, Sunday by Sunday" figure="next 8 weeks">
		{#if filledLine.length === 0}
			<EmptyState title="No Sundays yet" icon="calendar" />
		{:else}
			<AreaChart
				data={filledLine}
				caption="Share of jobs filled on each Sunday in the next eight weeks"
				current={0}
				height={170}
			/>
		{/if}
	</Card>

	<Card
		class="s-4 m-12"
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

	<!-- Row: every gap, then recent changes and sign-ins -->
	<Card
		class="s-8 m-12"
		title="Where the gaps are"
		titleId="gaps"
		figure={data.openCount}
		pad="flush"
	>
		{#if data.weeks.length === 0}
			<div class="pad">
				<EmptyState title="Every job is filled for the next eight weeks" icon="calendar">
					New gaps show up here the moment someone says they can't make it.
				</EmptyState>
			</div>
		{:else}
			<p class="lede">
				Names are people trained on that job, free that Sunday and happy with that service, the
				standby first.
			</p>
			<ol class="weeks" aria-labelledby="gaps">
				{#each data.weeks as w, i (w.date)}
					{@const d = dateParts(w.date)}
					<li class="week" use:reveal={{ index: i }}>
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
															</span>{:else if c.backup}<span class="tag">backup</span>{/if}
													</span>
												{/each}
											</span>
										{/if}
									</li>
								{/each}
							</ul>
						</div>
						<a class="fill" href="/admin/schedule#week-{w.date}">
							Fill<span class="visually-hidden"> {fmtDay(w.date)} in the Schedule</span>
						</a>
					</li>
				{/each}
			</ol>
		{/if}
	</Card>

	<div class="dash-col s-4 m-12">
		<Card
			title="Recent changes"
			figure={data.changes.length ? undefined : 'none yet'}
			link={{ href: '/admin/logs', label: 'All logs' }}
			pad="flush"
		>
			{#if data.changes.length === 0}
				<p class="pad quiet">Changes to the Schedule show up here as they happen.</p>
			{:else}
				<ul class="ui-list">
					{#each data.changes as c, i (i)}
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

		<Card
			title="Who has signed in"
			titleId="who"
			figure="{data.signedInThisMonth} this month"
			pad="flush"
		>
			{#if data.signIns.length === 0}
				<div class="pad">
					<EmptyState title="Nobody has signed in yet" icon="user">
						People sign in with the email on their Roster row.
					</EmptyState>
				</div>
			{:else}
				<ul class="ui-list" aria-labelledby="who">
					{#each data.signIns as s (s.rota)}
						<ListRow title={s.rota} meta={fmtAgo(s.lastSeen, now)}>
							{#snippet leading()}
								<span class="adm-avatar" aria-hidden="true">{s.rota.slice(0, 1)}</span>
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			{/if}
		</Card>
	</div>
</div>

<style>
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
	.lede {
		color: var(--ink2);
		padding: var(--s-4) var(--s-5) var(--s-2);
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

	/* The next gap */
	.next-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.next-list > li {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-4) var(--s-5);
	}
	.next-list > li + li {
		border-top: 1px solid var(--ln);
	}
	.more {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	/* Candidates as people rows: initial, name, why them (Asana's assignee rows). */
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.next-list .person {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		padding: 0;
		min-height: 44px;
	}
	.av {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink);
		font-weight: 700;
	}
	.av.first {
		background: var(--skybg);
		color: var(--acc);
	}
	.p-name {
		font-weight: 700;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.p-why {
		font-size: var(--t-sm);
		color: var(--ink2);
		text-align: right;
	}
	.foot {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		margin-top: auto;
		padding: var(--s-4) var(--s-5) var(--s-5);
		border-top: 1px solid var(--ln);
		background: var(--sf2);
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
		color: var(--acc);
		font-weight: 700;
		font-size: var(--t-sm);
		text-decoration: none;
		transition:
			border-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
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
