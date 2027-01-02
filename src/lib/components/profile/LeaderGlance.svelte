<script lang="ts">
	// The leaders' part of a person's panel in the team directory (DESIGN.md "Team directory"). Drawn
	// only for a leader (the panel decides with `peopleLink` and `manages`), it asks GET
	// /my/team/leader?who= when the person opens, so the directory's own data never carries it and a
	// volunteer never sees it. First what this leader may change, where it is (PersonControls), then
	// what is only read: Sundays ahead and the training note (`rota.read`). Calm words: "Not yet" is
	// never red. Their full profile draws the first part alone (`controls`): the rest has cards there.
	import { Badge, LoadProblem, Skeleton } from '#lib/components/ui/index.js';
	import { PART_LIMIT_MS, within } from '#lib/time-limit.js';
	import { shortDate } from '#lib/team.js';
	import { nothingToEdit, type PersonEdit } from '#lib/person-edit.js';
	import type { Glance } from '#lib/people-glance.js';
	import PersonControls from './PersonControls.svelte';

	let {
		rota,
		name,
		fullProfile,
		controls = false
	}: {
		rota: string;
		name: string;
		fullProfile: boolean;
		/** On their full profile: only what may be changed, without the email, which has its own card. */
		controls?: boolean;
	} = $props();

	type Answer = { glance: Glance | null; signOff: boolean; edit?: PersonEdit | null };
	let got = $state.raw<Answer | null>(null);
	let failed = $state(false);

	let again = $state(0);
	let shown = '';
	$effect(() => {
		void again;
		const who = rota;
		const ctl = new AbortController();
		// Read again after a save: what is on screen stays until the new answer is in.
		if (shown !== who) got = null;
		shown = who;
		failed = false;
		within(
			fetch(`/my/team/leader?who=${encodeURIComponent(who)}`, { signal: ctl.signal }),
			PART_LIMIT_MS
		)
			.then((r): Answer | Promise<Answer> => {
				if (r.ok) return r.json() as Promise<Answer>;
				// Nobody of this leader's own: this part has nothing to say, so it says nothing.
				if (r.status === 404 && !fullProfile) return { glance: null, signOff: false };
				throw new Error(String(r.status));
			})
			.then((d) => (got = d))
			.catch((e: unknown) => {
				if ((e as { name?: string })?.name !== 'AbortError' && !got) failed = true;
			});
		return () => ctl.abort();
	});

	const glance = $derived(got?.glance ?? null);
	const edit = $derived(got?.edit ?? null);
	// Without the controls (the pastor reads), the level is a word.
	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
	const levelWords = (l: string) =>
		l === 'Training' ? 'Learning' : l === 'Trained' ? 'Trained' : 'Not yet';
	const onJob = (l: string) => l === 'Trained' || l === 'Training';
	const sundayWords = (s: Glance['sundays'][number]) =>
		s.away
			? 'Away'
			: [s.jobs, s.standby && 'Standby', s.learning && 'Learning beside someone']
					.filter(Boolean)
					.join(', ');
	const jobs = $derived(
		edit?.teams.length ? [] : (glance?.jobs.filter((j) => onJob(j.level) || j.done > 0) ?? [])
	);
</script>

<section class="lead" aria-label="For leaders" aria-busy={!got && !failed}>
	{#if !controls && glance && (glance.under18 || (!edit?.roster && glance.status !== 'On rota'))}
		<div class="top">
			{#if !edit?.roster && glance.status !== 'On rota'}<Badge>Not on the schedule</Badge>{/if}
			{#if glance.under18}<Badge tone="info">Under 18</Badge>{/if}
		</div>
	{/if}

	{#if failed}
		<LoadProblem
			words={fullProfile
				? "The leaders' details did not load. The full profile has them."
				: "The leaders' details did not load."}
			retry={() => again++}
		/>
	{:else if !got}
		<Skeleton variant="lines" lines={8} delay={0} label="Getting their jobs and Sundays" />
	{:else}
		{#if edit && !nothingToEdit(edit)}
			<PersonControls
				{rota}
				{name}
				{edit}
				{glance}
				signOff={got.signOff}
				email={!controls}
				onchange={() => again++}
			/>
		{/if}

		{#if jobs.length && !controls}
			<div class="block">
				<h3>Jobs</h3>
				<ul class="rows">
					{#each jobs as j (j.job)}
						<li>
							<span class="job" style:--job="var(--{j.tone}solid)">{j.label}</span>
							<Badge tone={levelTone(j.level)}>{levelWords(j.level)}</Badge>
							{#if j.total && j.level !== 'Trained'}<span class="sub">
									{j.done} of {j.total} steps
								</span>{/if}
							{#if j.next && j.level !== 'Trained'}
								<span class="next">Next: {j.next.title}</span>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if glance && !controls}
			<div class="block">
				<h3>Sundays ahead</h3>
				{#if glance.sundays.length}
					<ul class="rows">
						{#each glance.sundays as s (s.id)}
							<li><span class="date">{shortDate(s.date)}</span><span>{sundayWords(s)}</span></li>
						{/each}
					</ul>
				{:else}
					<p class="sub">Nothing on the schedule ahead.</p>
				{/if}
			</div>

			{#if !edit?.roster && (glance.email || glance.emailHeld)}
				<div class="block">
					<h3>Email</h3>
					{#if glance.email}
						<a class="mail" href="mailto:{glance.email}">{glance.email}</a>
					{:else}
						<p class="sub">Kept off this panel. The full profile has it.</p>
					{/if}
				</div>
			{/if}

			{#if glance.note}
				<div class="block">
					<h3>Training note</h3>
					<p class="note">{glance.note}</p>
				</div>
			{/if}
		{/if}
	{/if}
</section>

<style>
	.lead {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-5);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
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
