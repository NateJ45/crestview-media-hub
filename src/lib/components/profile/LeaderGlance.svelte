<script lang="ts">
	// The leaders' part of a person's panel in the team directory (DESIGN.md "Team directory":
	// "For leaders"). Drawn only for `rota.read` (the panel passes `leader`), it asks GET
	// /my/team/leader?who= when the person opens, so the directory's own data never carries it
	// and a volunteer never sees it. Read only: sign-off is a link to the person's Learning tab
	// (signOffHref), never a write here. Calm words: "Not yet" is never red.
	import { Badge, Button, LoadProblem, Skeleton } from '#lib/components/ui/index.js';
	import { PART_LIMIT_MS, within } from '#lib/time-limit.js';
	import { shortDate } from '#lib/team.js';
	import { signOffHref } from '#lib/signoff-pick.js';
	import type { Glance } from '#lib/people-glance.js';

	let { rota }: { rota: string } = $props();

	let glance = $state<Glance | null>(null);
	let signOff = $state(false);
	let failed = $state(false);

	let again = $state(0);
	$effect(() => {
		void again;
		const who = rota;
		const ctl = new AbortController();
		glance = null;
		failed = false;
		within(
			fetch(`/my/team/leader?who=${encodeURIComponent(who)}`, { signal: ctl.signal }),
			PART_LIMIT_MS
		)
			.then((r) =>
				r.ok
					? (r.json() as Promise<{ glance: Glance; signOff: boolean }>)
					: Promise.reject(new Error(String(r.status)))
			)
			.then((d: { glance: Glance; signOff: boolean }) => {
				glance = d.glance;
				signOff = d.signOff;
			})
			.catch((e: unknown) => {
				if ((e as { name?: string })?.name !== 'AbortError') failed = true;
			});
		return () => ctl.abort();
	});

	const full = $derived(`/admin/people/${encodeURIComponent(rota)}`);
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
	// The Training tab writes "Not trained" as well as leaving a cell blank: both read "Not yet".
	const levelWords = (l: string) =>
		l === 'Training' ? 'Learning' : l === 'Trained' ? 'Trained' : 'Not yet';
	const onJob = (l: string) => l === 'Trained' || l === 'Training';
	const sundayWords = (s: Glance['sundays'][number]) =>
		s.away
			? 'Away'
			: [s.jobs, s.standby && 'Standby', s.learning && 'Learning beside someone']
					.filter(Boolean)
					.join(', ');
	const jobs = $derived(glance?.jobs.filter((j) => onJob(j.level) || j.done > 0) ?? []);
</script>

<section class="lead" aria-labelledby="lead-h" aria-busy={!glance && !failed}>
	<div class="top">
		<h3 id="lead-h">For leaders</h3>
		{#if glance && glance.status !== 'On rota'}<Badge>{glance.status}</Badge>{/if}
		{#if glance?.under18}<Badge tone="info">Under 18</Badge>{/if}
	</div>

	{#if failed}
		<LoadProblem
			words="The leaders' details did not load. The full profile has them."
			retry={() => again++}
		/>
	{:else if !glance}
		<Skeleton variant="lines" lines={5} delay={0} label="Getting their training and Sundays" />
	{:else}
		<div class="block">
			<h4>Training</h4>
			{#if jobs.length}
				<ul class="rows">
					{#each jobs as j (j.job)}
						<li>
							<span class="job" style:--job="var(--{j.tone}solid)">{j.label}</span>
							<Badge tone={levelTone(j.level)}>{levelWords(j.level)}</Badge>
							{#if j.total && j.level !== 'Trained'}<span class="sub">
									{j.done} of {j.total} steps
								</span>{/if}
							{#if j.next && j.level !== 'Trained'}
								<span class="next">
									Next: {j.next.title}
									{#if j.next.leader && signOff && j.av}
										<a href={signOffHref(glance.rota, j.job)}>Sign off</a>
									{/if}
								</span>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="sub">Not learning a job yet.</p>
			{/if}
		</div>

		<div class="block">
			<h4>Sundays ahead</h4>
			{#if glance.sundays.length}
				<ul class="rows">
					{#each glance.sundays as s (s.id)}
						<li><span class="date">{shortDate(s.date)}</span><span>{sundayWords(s)}</span></li>
					{/each}
				</ul>
			{:else}
				<p class="sub">Nothing on the rota ahead.</p>
			{/if}
		</div>

		{#if glance.email || glance.emailHeld}
			<div class="block">
				<h4>Roster email</h4>
				{#if glance.email}
					<a class="mail" href="mailto:{glance.email}">{glance.email}</a>
				{:else}
					<p class="sub">Kept off this panel. The full profile has it.</p>
				{/if}
			</div>
		{/if}

		{#if glance.note}
			<div class="block">
				<h4>Training note</h4>
				<p class="note">{glance.note}</p>
			</div>
		{/if}
	{/if}

	<Button href={full} variant="secondary" icon="user">Open full profile</Button>
</section>

<style>
	.lead {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
		border-top: 1px solid var(--ln);
		padding-top: var(--s-4);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	h3,
	h4 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	h4 {
		color: var(--ink3);
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.sub {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.block {
		display: grid;
		gap: var(--s-1h);
		width: 100%;
	}
	.rows {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1h) var(--s-2);
		min-width: 0;
	}
	.job {
		font-weight: var(--w-bold);
		border-left: 3px solid var(--job);
		padding-left: var(--s-2);
	}
	.next {
		flex-basis: 100%;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.next a {
		margin-left: var(--s-1h);
		font-weight: var(--w-bold);
	}
	.date {
		min-width: 4.5em; /* raw-ok: a column of short dates lines up */
		font-variant-numeric: tabular-nums;
		color: var(--ink2);
	}
	.mail {
		overflow-wrap: anywhere;
	}
	.note {
		white-space: pre-line;
	}
</style>
