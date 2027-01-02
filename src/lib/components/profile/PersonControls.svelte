<script lang="ts">
	// What a leader changes about one person, where the person is shown (the panel on People;
	// DESIGN.md "Team directory"): each job's level, On rota or not, how to reach them, services,
	// how often, and for an admin their place on each team. One press saves, a toast says what
	// happened and offers Undo. `edit` holds only what this viewer may save (person-edit.ts), and
	// every post goes to an action that checks it again, so a part that is missing here was never
	// sent. `glance` adds how far along each job is, for whoever may read it.
	import { untrack } from 'svelte';
	import {
		Button,
		IconTile,
		QuickEdit,
		QuickPick,
		QuickSelect,
		Switch
	} from '#lib/components/ui/index.js';
	import LeftBehind from '#lib/components/admin/LeftBehind.svelte';
	import { fmtDay } from '#lib/admin-format.js';
	import { quickSave, type QuickSave } from '#lib/forms/quick-save.js';
	import { expand } from '#lib/motion.js';
	import type { Glance } from '#lib/people-glance.js';
	import {
		LEVELS,
		LEVEL_WORDS,
		levelOf,
		type EditJob,
		type Level,
		type PersonEdit
	} from '#lib/person-edit.js';
	import {
		ROSTER_STATUSES,
		emailSlip,
		servicesInOrder,
		servicesLabel,
		type RosterField
	} from '#lib/roster-edit.js';
	import { signOffHref } from '#lib/signoff-pick.js';
	import type { Place } from '#lib/server/access-screen.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';

	let {
		rota,
		name,
		edit,
		glance,
		signOff,
		onchange
	}: {
		rota: string;
		name: string;
		edit: PersonEdit;
		glance: Glance | null;
		signOff: boolean;
		/** Something was saved, refused or put back: read the panel again. */
		onchange: () => void;
	} = $props();

	const first = $derived(name.trim().split(/\s+/)[0] || name);
	const uid = $props.id();

	// What was just picked shows at once, and gives way to the next answer from the hub.
	let picked = $state<Record<string, string>>({});
	let busy = $state<Record<string, boolean>>({});
	$effect(() => {
		void edit;
		// One still on its way keeps what was picked: this answer may have left before it.
		untrack(() => {
			picked = Object.fromEntries(Object.entries(picked).filter(([k]) => busy[k]));
		});
	});

	// Each control saves on its own, so two quick presses on two jobs both count.
	async function save(
		key: string,
		value: string,
		was: string,
		s: Omit<QuickSave, 'after'>
	): Promise<boolean> {
		if (busy[key]) return false;
		busy[key] = true;
		picked[key] = value;
		const ok = await quickSave({
			...s,
			after: (undone) => {
				if (undone) picked[key] = was;
				onchange();
			}
		});
		if (!ok) picked[key] = was;
		busy[key] = false;
		return ok;
	}

	// ---- Jobs ----
	const jobKey = (j: EditJob) => `job:${j.job}`;
	const level = (j: EditJob) => (picked[jobKey(j)] as Level | undefined) ?? levelOf(j.mark);
	const levels = (j: EditJob) =>
		LEVELS.map((l) => ({
			value: l,
			label: LEVEL_WORDS[l],
			off: j.upOnly && LEVELS.indexOf(l) < LEVELS.indexOf(level(j))
		}));
	const said = (j: EditJob, v: Level) =>
		v === 'Trained'
			? `${first} is trained on ${j.label}.`
			: v === 'Training'
				? `${first} is learning ${j.label}.`
				: `${first} is not on ${j.label} now.`;

	function setLevel(team: TeamId, j: EditJob, v: string) {
		const was = level(j);
		const post = (value: string, expected: string): Record<string, string> =>
			j.via === 'team'
				? { team, job: j.job, mark: JSON.stringify([edit.full, expected, value]) }
				: { name: j.via === 'av' ? edit.full : rota, job: j.job, value, expected };
		void save(jobKey(j), v, was, {
			action: {
				av: '/my/learn/team?/training',
				creative: '/my/team/people?/creativeMark',
				team: '/admin/setup?/marks'
			}[j.via],
			fields: post(v, picked[jobKey(j)] ?? j.mark),
			said: said(j, v as Level),
			undo: j.upOnly ? undefined : post(was, v)
		});
	}
	const progress = (j: EditJob) => glance?.jobs.find((g) => g.job === j.job);

	// ---- The Roster row ----
	type Field = Exclude<RosterField, 'creativeRota'>;
	const now = (f: Field) => picked[f] ?? edit.roster?.[f] ?? '';
	function setField(f: Field, v: string, words: string, extra: Record<string, string> = {}) {
		const was = now(f);
		const post = (value: string, expected: string) => ({
			name: rota,
			[f]: value,
			[`expected_${f}`]: expected
		});
		return save(f, v, was, {
			action: '/my/team/people?/rosterPerson',
			fields: { ...post(v, was), ...extra },
			said: 'openJobs' in extra ? undefined : words,
			// Jobs opened for cover may be taken by then, so that save is not put back from here.
			undo: 'openJobs' in extra ? undefined : post(was, v)
		});
	}

	// Coming off the rota with jobs still ahead asks what happens to them first, in place.
	let leaving = $state(false);
	let openThem = $state(true);
	const toOpen = $derived(edit.holds.filter((h) => h.mine));
	function setStatus(v: string) {
		if (v === 'Not on rota' && edit.holds.length) {
			openThem = true;
			leaving = true;
			return;
		}
		leaving = false;
		void setField('status', v, v === 'On rota' ? `${first} is on the rota.` : offWords);
	}
	const offWords = $derived(`${first} is off the rota.`);
	async function leave() {
		const extra = openThem && toOpen.length ? { openJobs: 'yes' } : undefined;
		if (await setField('status', 'Not on rota', offWords, extra)) leaving = false;
	}

	const maxOptions = $derived([
		{ value: '', label: 'No limit' },
		...edit.choices.maxPerMonth.map((v) => ({ value: v, label: v }))
	]);
	const getsOptions = [
		{ value: '', label: 'While on a rota' },
		{ value: 'Yes', label: 'Always' },
		{ value: 'No', label: 'Never' }
	];

	// ---- The Creative rota and teams ----
	const onCreative = $derived(picked.creative ? picked.creative === 'yes' : !!edit.creative);
	const setCreative = (on: boolean) => {
		const post = (v: boolean) => ({ name: rota, on: v ? 'yes' : 'no' });
		void save('creative', on ? 'yes' : 'no', on ? 'no' : 'yes', {
			action: '/my/team/people?/creativeRota',
			fields: post(on),
			undo: post(!on)
		});
	};
	const places = (t: { team: TeamId; place: { floor: boolean } }) => [
		...(t.place.floor ? [] : [{ value: 'none', label: 'Not on it' }]),
		{ value: 'member', label: 'Member' },
		{ value: 'lead', label: 'Leader' }
	];
	const place = (team: TeamId, stored: Place) => picked[`team:${team}`] ?? stored;
	function setPlace(team: TeamId, v: string, was: string) {
		const key = edit.access?.key ?? '';
		const post = (value: string) => ({ who: key, name: rota, field: team, value });
		void save(`team:${team}`, v, was, {
			action: '/admin/people/roles?/set',
			fields: post(v),
			undo: post(was)
		});
	}
</script>

{#each edit.teams as t (t.team)}
	<section aria-labelledby="{uid}-{t.team}">
		<h3 id="{uid}-{t.team}">{t.label} jobs</h3>
		<ul class="rows jobs">
			{#each t.jobs as j (j.job)}
				{@const g = progress(j)}
				<li>
					<span class="what">
						<IconTile icon={j.icon} hue={j.hue} size="sm" />
						<span class="words">
							<span class="nm">{j.label}</span>
							{#if g && level(j) === 'Training' && g.total}
								<span class="sub">
									{g.done} of {g.total} steps{#if g.next}. Next: {g.next.title}
										{#if g.next.leader && signOff && g.av}
											<a href={signOffHref(rota, g.job)}>Sign off</a>
										{/if}
									{/if}
								</span>
							{/if}
						</span>
					</span>
					<QuickPick
						options={levels(j)}
						value={level(j)}
						label="{first} on {j.label}"
						busy={busy[jobKey(j)]}
						onpick={(v) => setLevel(t.team, j, v)}
					/>
				</li>
			{/each}
		</ul>
	</section>
{/each}

{#if edit.roster || edit.creative !== null}
	<section aria-labelledby="{uid}-rota">
		<h3 id="{uid}-rota">Rota</h3>
		{#if edit.roster && !edit.full}
			<p class="sub">Put {first} on the rota to mark which jobs they can do.</p>
		{/if}
		<ul class="rows">
			{#if edit.roster}
				<li>
					<span class="nm">Status</span>
					<QuickPick
						options={ROSTER_STATUSES.map((v) => ({ value: v, label: v }))}
						value={leaving ? 'Not on rota' : now('status')}
						label="{first} on the AV rota"
						busy={busy.status}
						onpick={setStatus}
					/>
					{#if leaving}
						<div class="leave" transition:expand>
							<LeftBehind who={first} jobs={edit.holds} off bind:open={openThem} />
							<div class="acts">
								<Button type="button" busy={busy.status} busyLabel="Saving" onclick={leave}>
									{openThem && toOpen.length
										? `Take off and open ${toOpen.length} ${toOpen.length === 1 ? 'job' : 'jobs'}`
										: 'Take off the rota'}
								</Button>
								<Button type="button" variant="quiet" onclick={() => (leaving = false)}>
									Keep on
								</Button>
							</div>
						</div>
					{/if}
				</li>
				<li>
					<span class="nm">Email</span>
					{#if edit.roster.email === null}
						<span class="sub">Kept off this panel. The full profile has it.</span>
					{:else}
						<QuickEdit
							type="email"
							value={now('email')}
							label="{first}'s email"
							empty="Add an email"
							clearable
							check={emailSlip}
							onsave={(v) =>
								setField('email', v, v ? `${first}'s email is saved.` : 'Email removed.')}
						/>
					{/if}
				</li>
				<li>
					<label class="nm" for="{uid}-sv">Services</label>
					<QuickSelect
						id="{uid}-sv"
						options={servicesInOrder(edit.choices.services).map((v) => ({
							value: v,
							label: servicesLabel(v)
						}))}
						value={now('services')}
						busy={busy.services}
						onpick={(v) => setField('services', v, `${first}: ${servicesLabel(v).toLowerCase()}.`)}
					/>
				</li>
				<li>
					<label class="nm" for="{uid}-max">Most Sundays a month</label>
					<QuickSelect
						id="{uid}-max"
						options={maxOptions}
						value={now('maxPerMonth')}
						busy={busy.maxPerMonth}
						onpick={(v) =>
							setField(
								'maxPerMonth',
								v,
								v ? `${first}: ${v} a month at most.` : `${first}: no monthly limit.`
							)}
					/>
				</li>
				<li>
					<span class="nm">Last Sunday</span>
					<QuickEdit
						type="date"
						value={now('until')}
						shown={now('until') ? fmtDay(now('until')) : undefined}
						label="{first}'s last Sunday on the rota"
						empty="No end date"
						clearable
						onsave={(v) =>
							setField(
								'until',
								v,
								v ? `${first} is on the rota until ${fmtDay(v)}.` : `${first} stays on the rota.`
							)}
					/>
				</li>
				<li>
					<label class="nm" for="{uid}-gets">Gets the rota email</label>
					<QuickSelect
						id="{uid}-gets"
						options={getsOptions}
						value={now('getsRota')}
						busy={busy.getsRota}
						onpick={(v) =>
							setField(
								'getsRota',
								v,
								v === 'No'
									? `${first} will not get the rota email.`
									: v
										? `${first} always gets the rota email.`
										: `${first} gets the rota email while on a rota.`
							)}
					/>
				</li>
			{/if}
			{#if edit.creative !== null}
				<li>
					<span class="nm">Creative rota</span>
					<Switch
						box
						checked={onCreative}
						label="Creative rota for {first}"
						disabled={busy.creative}
						onchange={setCreative}
					/>
				</li>
			{/if}
		</ul>
	</section>
{/if}

{#if edit.access}
	<section aria-labelledby="{uid}-teams">
		<h3 id="{uid}-teams">Teams and leading</h3>
		<ul class="rows">
			{#each edit.access.teams as t (t.team)}
				<li>
					<span class="nm">{TEAM_LABELS[t.team]}</span>
					<QuickPick
						options={places(t)}
						value={place(t.team, t.place.place)}
						label="{first} on {TEAM_LABELS[t.team]}"
						busy={busy[`team:${t.team}`]}
						onpick={(v) => setPlace(t.team, v, place(t.team, t.place.place))}
					/>
				</li>
			{/each}
		</ul>
		{#if edit.access.admin}
			<p class="sub">{first} is also an admin, which is set outside the hub.</p>
		{/if}
	</section>
{/if}

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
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
	}
	.sub {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		overflow-wrap: anywhere;
	}
	.sub a {
		font-weight: var(--w-semi);
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
	}
	.rows li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
	}
	.rows li + li {
		border-top: 1px solid var(--ln);
	}
	.what {
		display: flex;
		flex: 1 1 8rem;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.words {
		display: grid;
		min-width: 0;
	}
	/* A phone: the levels take their own line, each a third of it, easy to hit. */
	@media (max-width: 479.98px) {
		.jobs :global(.qp) {
			display: flex;
			flex-basis: 100%;
		}
	}
	.nm {
		font-weight: var(--w-medium);
		overflow-wrap: anywhere;
	}
	.leave {
		display: grid;
		gap: var(--s-3);
		flex-basis: 100%;
		min-width: 0;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
