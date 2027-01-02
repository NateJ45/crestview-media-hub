<script lang="ts">
	// One job in the side panel, opened from its team's card on People (DESIGN.md "Team directory"):
	// who can do it, one press a person, then the job itself: its name, how early they arrive, its
	// look, and "Stop using this job". Everything saves at once with Undo (`quickSave`) through the
	// actions Rota setup and the training board always had. Drawn only for a leader of the job's
	// own team, and asked for when it opens (GET /my/team/job), so the page never carries it.
	import { untrack } from 'svelte';
	import {
		Button,
		LoadProblem,
		QuickEdit,
		QuickPick,
		QuickRow,
		QuickRows,
		QuickSelect,
		Sheet,
		Skeleton,
		Switch
	} from '#lib/components/ui/index.js';
	import {
		FIRST_JOB_STEM,
		HUE_WORDS,
		JOB_ICON_CHOICES,
		JOB_ICON_WORDS,
		catalog,
		jobHues,
		type JobHue
	} from '#lib/catalog.js';
	import { plural } from '#lib/format.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import type { JobDesk } from '#lib/job-desk.js';
	import { expand } from '#lib/motion.js';
	import { LEVELS, LEVEL_WORDS, levelOf, levelPost, levelSaid } from '#lib/person-edit.js';
	import type { Level } from '#lib/person-edit.js';
	import { PART_LIMIT_MS, within } from '#lib/time-limit.js';

	let {
		jobKey,
		personHref,
		onclose
	}: {
		/** The job to show; null while it is closed. */
		jobKey: string | null;
		/** A person's own panel on this page. */
		personHref: (rota: string) => string;
		onclose: () => void;
	} = $props();

	let desk = $state.raw<JobDesk | null>(null);
	let failed = $state(false);
	let again = $state(0);
	// The order people stand in is set when the job opens, so a press never moves a row away.
	let order: string[] = [];
	$effect(() => {
		void again;
		const key = jobKey;
		if (!key) return;
		const fresh = untrack(() => desk?.job.key !== key);
		if (fresh) {
			desk = null;
			picked = {};
			stopping = false;
		}
		failed = false;
		const ctl = new AbortController();
		within(
			fetch(`/my/team/job?job=${encodeURIComponent(key)}`, { signal: ctl.signal }),
			PART_LIMIT_MS
		)
			.then((r) =>
				r.ok ? (r.json() as Promise<JobDesk>) : Promise.reject(new Error(String(r.status)))
			)
			.then((d) => {
				if (fresh) {
					const rank = (m: string) => -LEVELS.indexOf(levelOf(m));
					order = d.people.toSorted((a, b) => rank(a.mark) - rank(b.mark)).map((p) => p.rota);
				}
				picked = Object.fromEntries(Object.entries(picked).filter(([k]) => busy[k]));
				desk = d;
			})
			.catch((e: unknown) => {
				if ((e as { name?: string })?.name !== 'AbortError' && !desk) failed = true;
			});
		return () => ctl.abort();
	});

	const job = $derived(desk?.job ?? null);
	// The name is known from the list before the rest is in, and stays while the panel slides away.
	let title = $state('Job');
	$effect(() => {
		const name = job?.name ?? catalog().jobs.find((j) => j.key === jobKey)?.name;
		if (name) title = name;
	});

	// ---- Who can do it ----
	type Who = JobDesk['people'][number];
	let picked = $state<Record<string, string>>({});
	let busy = $state<Record<string, boolean>>({});
	let find = $state('');
	const level = (p: Who) => levelOf(picked[p.rota] ?? p.mark);
	const firstName = (p: Who) => p.name.trim().split(/\s+/)[0] || p.rota;
	const people = $derived(
		(desk?.people ?? [])
			.toSorted((a, b) => order.indexOf(a.rota) - order.indexOf(b.rota))
			.filter((p) => !find.trim() || p.name.toLowerCase().includes(find.trim().toLowerCase()))
	);
	const count = (l: Level) => (desk?.people ?? []).filter((p) => level(p) === l).length;
	const upOnly = $derived(desk?.via === 'creative');

	async function setLevel(p: Who, v: string) {
		if (!desk || busy[p.rota]) return;
		const d = desk;
		const was = level(p);
		const j = { job: d.job.key, via: d.via };
		const { action, fields } = levelPost(d.job.team, j, p, v, picked[p.rota] ?? p.mark);
		busy[p.rota] = true;
		picked[p.rota] = v;
		const ok = await quickSave({
			action,
			fields,
			said: levelSaid(firstName(p), d.job.name, v as Level),
			undo: upOnly ? undefined : levelPost(d.job.team, j, p, was, v).fields,
			after: (undone) => {
				if (undone) picked[p.rota] = was;
				again++;
			}
		});
		if (!ok) picked[p.rota] = was;
		busy[p.rota] = false;
	}

	// ---- The job itself ----
	type Words = Pick<JobDesk['job'], 'name' | 'icon' | 'hue' | 'arriveMinutes' | 'dayWide'>;
	let saving = $state(false);
	const post = (j: JobDesk['job'], words: Words, version: number) => ({
		team: j.team,
		key: j.key,
		op: 'save',
		version: String(version),
		name: words.name,
		hue: words.hue,
		icon: words.icon,
		arrive: String(words.arriveMinutes),
		...(words.dayWide ? { dayWide: 'on' } : {})
	});
	async function saveJob(change: Partial<Words>, said: string): Promise<boolean> {
		if (!desk || saving) return false;
		const was = desk;
		const next = { ...was.job, ...change, version: was.job.version + 1 };
		saving = true;
		desk = { ...was, job: next };
		const ok = await quickSave({
			action: '/admin/setup?/job',
			fields: post(was.job, next, was.job.version),
			said,
			undo: post(was.job, was.job, next.version),
			after: () => again++
		});
		if (!ok) desk = was;
		saving = false;
		return ok;
	}

	const MINUTES = [0, 15, 30, 45, 60, 75, 90];
	const arrive = (m: number) => (m ? `${m} minutes early` : 'At the start');
	const minutes = $derived(
		[...new Set([...MINUTES, job?.arriveMinutes ?? 30])]
			.sort((a, b) => a - b)
			.map((m) => ({ value: String(m), label: arrive(m) }))
	);
	// A first job wears a palette colour by name; a job added in the hub follows a first job's.
	const hueWords = (h: JobHue) => {
		const first = catalog().jobs.find((j) => j.team === job?.team && FIRST_JOB_STEM[j.key] === h);
		return first && !job?.first ? `Same as ${first.name}` : HUE_WORDS[h];
	};

	let stopping = $state(false);
	async function stop() {
		if (!job || saving) return;
		const { team, key, name } = job;
		const fields = (op: string) => ({ team, key, name, op });
		saving = true;
		const ok = await quickSave({
			action: '/admin/setup?/job',
			fields: fields('retire'),
			said: `${name} is not used any more.`,
			undo: fields('restore')
		});
		saving = false;
		if (ok) onclose();
	}
</script>

<Sheet
	bind:open={
		() => !!jobKey,
		(v) => {
			if (!v) onclose();
		}
	}
	{title}
	side="right"
	size="tall"
>
	{#if failed}
		<LoadProblem words="This job did not load." retry={() => again++} />
	{:else if !desk || !job}
		<Skeleton variant="rows" lines={6} delay={0} label="Getting who can do it" />
	{:else}
		<div class="panel">
			<QuickRows
				title="Who can do it"
				aside="{count('Trained')} trained, {count('Training')} learning"
			>
				{#snippet before()}
					{#if desk && desk.people.length > 12}
						<input
							class="input"
							type="search"
							placeholder="Find someone"
							aria-label="Find someone"
							bind:value={find}
						/>
					{/if}
					{#if !people.length}
						<p>
							{find.trim()
								? 'Nobody by that name.'
								: 'Nobody is on this team yet. Add a person first.'}
						</p>
					{/if}
				{/snippet}
				{#each people as p (p.rota)}
					<QuickRow label={p.name} href={personHref(p.rota)} pick>
						<QuickPick
							options={LEVELS.map((l) => ({
								value: l,
								label: LEVEL_WORDS[l],
								off: upOnly && LEVELS.indexOf(l) < LEVELS.indexOf(level(p))
							}))}
							value={level(p)}
							label="{firstName(p)} on {job.name}"
							busy={busy[p.rota]}
							onpick={(v) => setLevel(p, v)}
						/>
					</QuickRow>
				{/each}
			</QuickRows>

			{#if desk.mayEdit}
				<QuickRows title="The job">
					<QuickRow label="Name">
						<QuickEdit
							value={job.name}
							label="the name of {job.name}"
							maxlength={24}
							onsave={(v) => saveJob({ name: v }, `It is called ${v} now.`)}
						/>
					</QuickRow>
					<QuickRow label="Arrives" id="jp-arrive">
						<QuickSelect
							id="jp-arrive"
							options={minutes}
							value={String(job.arriveMinutes)}
							busy={saving}
							onpick={(v) =>
								saveJob(
									{ arriveMinutes: Number(v) },
									`${job.name} arrives ${arrive(Number(v)).toLowerCase()}.`
								)}
						/>
					</QuickRow>
					<QuickRow label="Colour" id="jp-hue" tile={{ icon: job.icon, hue: job.hue }}>
						<QuickSelect
							id="jp-hue"
							options={jobHues(job.team).map((h) => ({ value: h, label: hueWords(h) }))}
							value={job.hue}
							busy={saving}
							onpick={(v) => saveJob({ hue: v as JobHue }, `${job.name} has its new colour.`)}
						/>
					</QuickRow>
					<QuickRow label="Icon" id="jp-icon">
						<QuickSelect
							id="jp-icon"
							options={JOB_ICON_CHOICES.map((i) => ({ value: i, label: JOB_ICON_WORDS[i] }))}
							value={job.icon}
							busy={saving}
							onpick={(v) => saveJob({ icon: v as Words['icon'] }, `${job.name} has its new icon.`)}
						/>
					</QuickRow>
					{#if !job.first}
						<QuickRow label="One person for the whole day">
							<Switch
								box
								checked={job.dayWide}
								label="One person for the whole day on {job.name}"
								disabled={saving}
								onchange={(on) =>
									saveJob(
										{ dayWide: on },
										on
											? `One person does ${job.name} all day.`
											: `${job.name} has its own person at each service.`
									)}
							/>
						</QuickRow>
					{/if}
				</QuickRows>

				{#if stopping}
					<div
						class="stop"
						transition:expand
						onintroend={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
					>
						<p>
							From tomorrow {job.name} leaves {desk.via === 'team'
								? "your team's list, its coming dates and the event pickers"
								: 'every Sunday and special on the schedule, the pickers, open places, emails, the public pages and the Academy'}.
							Past dates keep it.
						</p>
						{#if desk.upcoming}
							<p>
								{plural(desk.upcoming, 'upcoming date')}
								{desk.upcoming === 1 ? 'has' : 'have'} someone on it. The hub tells them they are off.
							</p>
						{/if}
						<div class="acts">
							<Button
								type="button"
								variant="secondary"
								busy={saving}
								busyLabel="Stopping"
								onclick={stop}
							>
								Stop using it
							</Button>
							<Button type="button" variant="quiet" onclick={() => (stopping = false)}>
								Keep it
							</Button>
						</div>
					</div>
				{:else}
					<div>
						<Button type="button" variant="quiet" onclick={() => (stopping = true)}>
							Stop using this job
						</Button>
					</div>
				{/if}
			{/if}
		</div>
	{/if}
</Sheet>

<style>
	.panel,
	.stop {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
	}
	.panel {
		gap: var(--s-5);
	}
	/* It scrolls itself into view as it opens: never flush with the panel's edge. */
	.stop {
		scroll-margin-block: var(--s-4);
	}
	p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
