<script lang="ts">
	// The full rota, read only: every service from today on with the whole team, by Sunday (cards
	// in a grid that fills the width, a month heading between) or by person (each name with their
	// services). Your own jobs carry "You". Only names, jobs, standby, learning and the service
	// note reach this page (src/lib/full-rota.ts); away dates and contacts never do.
	// Coming up, or Earlier (?when=past, newest first). Where the viewer may open them (`links`),
	// names go to the person's profile beside their avatar, jobs to the job's page in the Academy,
	// and each day to its order of service (`/my/this-sunday/order?date=`).
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { dayDate, longDate } from '#lib/team.js';
	import { plural } from '#lib/format.js';
	import {
		AutoGrid,
		Badge,
		Card,
		EmptyState,
		FootLink,
		JobCell,
		PageHeader,
		PersonLink,
		SectionHeader,
		Segmented,
		StatusMark
	} from '#lib/components/ui/index.js';
	import type { RotaDay } from '#lib/full-rota.js';
	import type { PageProps } from './$types';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let { data }: PageProps = $props();

	// The view and the span live in the URL (?view=person, ?when=past), so a shared link opens
	// the same one.
	const view = $derived(data.view);
	const past = $derived(data.when === 'past');
	function setParam(key: string, value: string | null) {
		const u = new URL(page.url.href);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	const setView = (v: string) => setParam('view', v === 'person' ? 'person' : null);
	const setWhen = (v: string) => setParam('when', v === 'past' ? 'past' : null);

	// Where a name, a job and a day go. Nothing links where the viewer may not go.
	const profileHref = (name: string, mine: boolean) =>
		mine ? '/my/details#profile' : `/my/team?who=${encodeURIComponent(name)}`;
	const PATH_JOB: Record<Job, string> = {
		sound: 'sound',
		pp: 'pro',
		stream: 'stream',
		cam: 'camera',
		photo: 'photo',
		video: 'video'
	};
	const jobHref = (tone: string) => `/my/learn/paths?job=${PATH_JOB[tone as Job] ?? 'sound'}`;
	const orderHref = (date: string) =>
		`/my/this-sunday/order?date=${date}${past ? '&back=past' : ''}`;

	const monthWords = new Intl.DateTimeFormat('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const month = (key: string) => monthWords.format(new Date(`${key}-01T00:00:00Z`));
	const services = $derived(data.months.reduce((n, m) => n + m.days.length, 0));

	// The jobs of one service day, grouped Traditional, Contemporary, then both services.
	const groups = (d: RotaDay) =>
		['Traditional', 'Contemporary', 'Both services']
			.map((service) => ({ service, jobs: d.jobs.filter((j) => j.service === service) }))
			.filter(
				(g) =>
					g.jobs.length &&
					!g.jobs.every((j) => j.name === '—' || (g.service === 'Both services' && !j.name))
			);
</script>

<svelte:head><title>Full rota · Crestview Media Team</title></svelte:head>

{#snippet who(name: string, mine: boolean, small = false)}
	<PersonLink
		{name}
		you={mine}
		size={small ? 24 : 32}
		href={data.links.profiles ? profileHref(name, mine) : undefined}
	/>
{/snippet}

<div class="page-wrap">
	<PageHeader
		title="Full rota"
		lede={past
			? 'Who was on over the past year, newest first. Open a day for its order of service.'
			: 'Who is on every Sunday from now on. Read only: a coordinator changes it.'}
	>
		{#snippet actions()}
			<span class="cluster">
				<Segmented
					name="rota-when"
					legend="Which Sundays"
					value={data.when}
					onchange={setWhen}
					options={[
						{ value: 'ahead', label: 'Coming up' },
						{ value: 'past', label: 'Earlier' }
					]}
				/>
				<Segmented
					name="rota-view"
					legend="Show the rota"
					value={view}
					onchange={setView}
					options={[
						{ value: 'sunday', label: 'By Sunday' },
						{ value: 'person', label: 'By person' }
					]}
				/>
			</span>
		{/snippet}
	</PageHeader>

	{#if services === 0}
		{#if past}
			<EmptyState title="No earlier Sundays in the rota copy" icon="calendar">
				The rota copy holds only the Sundays the Sheet still has.
			</EmptyState>
		{:else}
			<EmptyState title="No Sundays in the rota copy yet" icon="calendar">
				The rota comes from the Sheet. Check back after the next update.
			</EmptyState>
		{/if}
	{:else if view === 'person'}
		<p class="fine">
			{plural(data.people.length, 'person', 'people')} on the rota {past
				? 'over the past year'
				: 'from now on'}.
		</p>
		<AutoGrid min="17rem" label="Everyone's Sundays">
			{#each data.people as p (p.name)}
				<Card title={p.name} figure={plural(p.days.length, 'service')} level={2}>
					{#snippet action()}{#if p.mine}<StatusMark tone="neutral">You</StatusMark>{/if}{/snippet}
					<div>{@render who(p.name, p.mine)}</div>
					<ul class="pa-list">
						{#each p.days as d (d.id)}
							<li>
								{#if data.links.order}
									<a href={orderHref(d.date)}>
										<strong>{longDate(d.date)}{d.note ? `, ${d.note}` : ''}</strong>
									</a>
								{:else}
									<strong>{longDate(d.date)}{d.note ? `, ${d.note}` : ''}</strong>
								{/if}
								<span class="fine">{d.jobs.join(', ')}</span>
							</li>
						{/each}
					</ul>
				</Card>
			{/each}
		</AutoGrid>
	{:else}
		{#each data.months as m (m.key)}
			<SectionHeader title={month(m.key)} />
			<AutoGrid min="19.5rem" label={month(m.key)}>
				{#each m.days as d (d.id)}
					<Card title={dayDate(d.date)} level={3}>
						{#snippet action()}
							<span class="cluster">
								{#if d.mine}<StatusMark tone="neutral">
										{past ? 'You were on' : "You're on"}
									</StatusMark>{/if}
								{#if d.special}<Badge tone="info">Special</Badge>{/if}
								{#if d.open && !past}<Badge tone="warn">{d.open} needed</Badge>{/if}
							</span>
						{/snippet}
						{#if d.note}<p class="fine">{d.note}</p>{/if}
						{#each groups(d) as g (g.service)}
							<h4 class="fine">{g.service}</h4>
							<ul class="pa-list rows">
								{#each g.jobs as j (j.key)}
									{#if j.name !== '—' && !(g.service === 'Both services' && !j.name)}
										<li>
											<JobCell
												job={j.tone as Job}
												name={j.job}
												href={data.links.jobs ? jobHref(j.tone) : undefined}
											/>
											{#if j.name}
												{@render who(j.name, j.mine)}
											{:else}
												<span>
													<Badge tone={past ? 'neutral' : 'warn'}>
														{past ? 'Nobody' : 'Needed'}
													</Badge>
												</span>
											{/if}
										</li>
									{/if}
								{/each}
							</ul>
						{/each}
						{#if d.standby || d.learning}
							<p class="cluster fine">
								{#if d.standby}<span class="cluster">
										Standby: {@render who(d.standby, d.standby === data.me, true)}
									</span>{/if}
								{#if d.learning}<span class="cluster">
										Learning: {@render who(d.learning, d.learning === data.me, true)}
									</span>{/if}
							</p>
						{/if}
						{#if data.links.order}
							<FootLink href={orderHref(d.date)} label="Order of service" />
						{/if}
					</Card>
				{/each}
			</AutoGrid>
		{/each}
	{/if}
</div>
