<script lang="ts">
	// Coordinator overview: one "Needs attention" list first (people who can't make it, open
	// slots in the next eight weeks with the people who could fill them, volunteers' "I can do
	// this" offers with "Put them in", new enquiries and
	// whether their email went), then the headline numbers, then the charts and the quieter
	// cards. Where the sidebar already offers a place, the overview does not link to it again.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { SLOT_INFO } from '#lib/admin-info.js';
	import Icon from '#lib/components/Icon.svelte';
	import { joinFormUrl } from '#lib/content/involved.js';
	import { reveal, vtName } from '#lib/motion.js';
	import {
		Avatar,
		Badge,
		BarChart,
		Button,
		Card,
		EmptyState,
		ListRow,
		KpiStrip,
		Menu,
		Meter,
		ProgressBar,
		StatusMark
	} from '#lib/components/ui/index.js';
	import OfferRow from '#lib/components/admin/OfferRow.svelte';
	import AdminHeader from './AdminHeader.svelte';
	import GapAsk from './GapAsk.svelte';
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

	// People who said they can't make it, unless the gap list below already says so.
	const cants = $derived(
		data.confirmCard.cant.filter(
			(p) =>
				!data.weeks.some(
					(w) =>
						w.date === data.confirmCard.date &&
						w.slots.some((s) => s.slot === p.slot && s.decline?.person === p.person)
				)
		)
	);
	const gapCount = $derived(data.weeks.reduce((n, w) => n + w.slots.length, 0));
	// Open offers count; ones filled another way show for a week but ask nothing of anyone.
	const openOffers = $derived(data.offers.filter((o) => o.status === 'open').length);
	const attention = $derived(cants.length + gapCount + openOffers + data.enquiries.length);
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

<AdminHeader title="{hello}, {data.rota}">
	{#snippet actions()}
		<Menu items={[{ label: 'Copy the join form link', onselect: copyJoin }]} />
		<span class="visually-hidden" role="status">{copied ? 'Join form link copied' : ''}</span>
	{/snippet}
</AdminHeader>

<div class="dash">
	<Card
		class="s-12"
		title="Needs attention"
		titleId="attn"
		figure={attention ? `${attention} to look at` : undefined}
		figureTone="warn"
		link={{ href: '/admin/enquiries', label: 'Enquiries board' }}
		pad="flush"
	>
		{#if attention === 0 && data.offers.length === 0}
			<p class="calm">
				<Icon name="check" size={24} />
				<strong>Nothing needs you</strong>
				<span>
					Every job for the next eight weeks has a name, and nobody is waiting on an answer.
				</span>
			</p>
		{:else}
			<ul class="ui-list" aria-labelledby="attn">
				{#each cants as p (p.person + p.slot)}
					<ListRow
						title="{p.person} can't make it"
						meta="{SLOT_INFO[p.slot].job}, {SLOT_INFO[p.slot].service}, {fmtDay(
							data.confirmCard.date ?? ''
						)}"
					>
						{#snippet trailing()}
							<Button variant="secondary" href="/admin/schedule#week-{data.confirmCard.date}">
								Find cover
							</Button>
						{/snippet}
					</ListRow>
				{/each}
				{#each data.offers as o (o.id)}
					<OfferRow
						offer={o}
						day={fmtDay(o.date)}
						ago={fmtAgo(o.createdAt, now)}
						canEdit={data.canEdit}
					/>
				{/each}
				{#each data.weeks as w, i (w.date)}
					{@const d = dateParts(w.date)}
					<li class="att" class:soonest={i === 0} use:reveal={{ index: i }}>
						<span
							class="adm-date warn"
							style:view-transition-name={vtName('week', w.date)}
							aria-hidden="true"
						>
							<small>{d.month}</small><strong>{d.day}</strong>
						</span>
						<div class="body">
							<h3>
								{fmtDay(w.date)}: {w.slots.length}
								{w.slots.length === 1 ? 'open slot' : 'open slots'}
								{#if w.slots.some((s) => s.special)}<Badge tone="info">Special service</Badge>{/if}
							</h3>
							{#each w.slots as s (`${s.id}:${s.slot}`)}
								{@const info = SLOT_INFO[s.slot]}
								<div class="gap">
									<span class="what">
										<Badge tone={info.tone as Tone} dot>{info.job}</Badge>
										<Badge tone={info.service === 'Traditional' ? 'svcT' : 'svcC'}>
											{info.service}
										</Badge>
									</span>
									{#if s.candidates.length === 0 && !s.request && !s.decline?.suggested}
										<span class="none">Nobody free and trained. Ask around, or train someone.</span>
									{:else}
										<GapAsk {s} canEdit={data.canEdit} {now} />
									{/if}
								</div>
							{/each}
						</div>
						<Button
							variant={i === 0 ? 'primary' : 'secondary'}
							href="/admin/schedule#week-{w.date}"
						>
							Fill<span class="visually-hidden"> {fmtDay(w.date)} in the Schedule</span>
						</Button>
					</li>
				{/each}
				{#each data.enquiries as e (e.id)}
					<ListRow
						title="{e.name} asked to try a Sunday"
						meta="{e.job}. {e.contact}{e.when ? `. ${fmtAgo(e.when, now)}` : ''}"
					>
						{#snippet status()}
							{#if e.emailed === 'sent'}
								<Badge tone="ok" dot>Coordinators emailed</Badge>
							{:else if e.emailed === 'failed'}
								<Badge tone="warn" dot>Email not sent</Badge>
							{/if}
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
								<Button type="submit" variant="secondary" disabled={busy[e.id]}>
									{busy[e.id] ? 'Saving' : 'Answered'}<span class="visually-hidden">
										, {e.name}
									</span>
								</Button>
							</form>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{/if}
	</Card>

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
						: 'All filled for 8 weeks'
			},
			{
				label: 'People on the rota',
				value: data.onRotaCount,
				tone: 'sky',
				hint: 'From the Roster tab'
			},
			{
				label: 'Signed in this month',
				value: data.signedInThisMonth,
				tone: 'ok',
				hint: `${data.signedIn} ${data.signedIn === 1 ? 'person has' : 'people have'} ever signed in`
			},
			{ label: 'Trained on a job', value: data.trainedCount, hint: trainedHint }
		]}
	/>

	<Card
		class="s-8 m-12"
		title="Jobs filled each Sunday"
		figure="{filledPct}% filled"
		figureTone={filledPct === 100 ? 'ok' : 'default'}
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
				height={200}
			/>
			<p class="quiet">
				{#if worst}
					Striped means still open. Most on {fmtDay(worst.date)}: {worst.open} of {worst.needed}.
				{:else}
					Every job is filled for the next eight weeks.
				{/if}
			</p>
		{/if}
	</Card>

	<Card class="s-4 m-12" title="Coverage by job" figure="{filled} of {needed}">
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
	>
		{#if !data.confirmCard.date}
			<p class="quiet">No Sundays in the rota copy yet.</p>
		{:else}
			<p class="quiet">
				{fmtDay(data.confirmCard.date)}. People say "I'll be there" on My Sundays.
			</p>
			<div class="grid-auto" aria-labelledby="conf">
				<section aria-labelledby="conf-not">
					<h3 id="conf-not">Not yet {data.confirmCard.notYet.length}</h3>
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
				<section aria-labelledby="conf-yes">
					<h3 id="conf-yes">Confirmed {data.confirmCard.confirmed.length}</h3>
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
				<section aria-labelledby="conf-cant">
					<h3 id="conf-cant">Can't make it {data.confirmCard.cant.length}</h3>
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

	<Card
		class="s-6 m-12"
		title="Recent changes"
		figure={data.changes.length ? undefined : 'none yet'}
		pad="flush"
	>
		{#if data.changes.length === 0}
			<p class="quiet pad">Changes to the Schedule show up here as they happen.</p>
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
			<p class="quiet">
				<strong>
					{data.signedIn} of {data.onRotaCount}
					{data.onRotaCount === 1 ? 'person has' : 'people have'} signed in.
				</strong>
				People sign in with the email on their Roster row.
			</p>
		</div>
		{#if data.signIns.length > 0}
			<ul class="ui-list" aria-labelledby="who">
				{#each data.signIns.slice(0, 4) as s (s.rota)}
					<ListRow title={s.rota} meta={fmtAgo(s.lastSeen, now)}>
						{#snippet leading()}
							<Avatar name={s.rota} />
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{/if}
	</Card>

	<Card class="s-12" title="Training by job" figure="{data.trainedCount} trained">
		<div class="bars">
			{#each data.trainStats as t (t.job)}
				<ProgressBar
					value={t.trained}
					max={trainMax}
					label={t.job}
					unit={t.learning > 0 ? `trained, and ${t.learning} learning` : 'trained'}
					tone={t.tone}
				/>
			{/each}
		</div>
	</Card>
</div>

<style>
	.calm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		padding: var(--s-4) var(--s-5);
		color: var(--ink2);
	}
	.calm :global(svg) {
		color: var(--ok);
	}
	.pad,
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
	.pad {
		padding: var(--s-5);
	}
	.bars,
	.att .body,
	.gap {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.bars {
		gap: var(--s-4);
	}
	.conf-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--tap);
		margin: 0;
	}
	.signin {
		display: flex;
		align-items: center;
		gap: var(--s-5);
		padding: var(--s-5);
	}
	.att {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-3) var(--s-4);
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.att.soonest {
		background: color-mix(in srgb, var(--warnbg) 55%, var(--sf));
		box-shadow: inset 4px 0 0 var(--warn);
	}
	.att h3 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-md);
	}
	.gap {
		gap: var(--s-2);
	}
	.what {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.none {
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.att > :global(a) {
		grid-column: 2;
		justify-self: start;
	}
	@media (min-width: 640px) {
		.att {
			grid-template-columns: auto minmax(0, 1fr) auto;
		}
		.att > :global(a) {
			grid-column: 3;
			grid-row: 1;
		}
	}
</style>
