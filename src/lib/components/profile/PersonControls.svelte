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
		QuickEdit,
		QuickPick,
		QuickRow,
		QuickRows,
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
		levelPost,
		levelSaid,
		type EditJob,
		type Level,
		type PersonEdit
	} from '#lib/person-edit.js';
	import {
		ROSTER_STATUSES,
		STATUS_WORDS,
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
		email = true,
		onchange
	}: {
		rota: string;
		name: string;
		edit: PersonEdit;
		glance: Glance | null;
		signOff: boolean;
		/** false: their address is changed beside this, not in it (their full profile). */
		email?: boolean;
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
	function setLevel(team: TeamId, j: EditJob, v: string) {
		const was = level(j);
		const who = { rota, full: j.under };
		const { action, fields } = levelPost(team, j, who, v, picked[jobKey(j)] ?? j.mark);
		void save(jobKey(j), v, was, {
			action,
			fields,
			said: levelSaid(first, j.label, v as Level),
			undo: j.upOnly ? undefined : levelPost(team, j, who, was, v).fields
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

	// Coming off the schedule, now or after a last Sunday, with jobs still ahead asks what happens to
	// them first, in place.
	let leaving = $state<{ field: 'status' | 'until'; value: string } | null>(null);
	let openThem = $state(true);
	const left = $derived(
		leaving?.field === 'until' ? edit.holds.filter((h) => h.date > leaving!.value) : edit.holds
	);
	const toOpen = $derived(left.filter((h) => h.mine));
	function ask(field: 'status' | 'until', value: string) {
		openThem = true;
		leaving = { field, value };
	}
	const leftWords = (field: 'status' | 'until', v: string) =>
		field === 'until'
			? v
				? `${first} is on the schedule until ${fmtDay(v)}.`
				: `${first} stays on the schedule.`
			: v === 'On rota'
				? `${first} is on the schedule.`
				: `${first} is off the schedule.`;
	function setStatus(v: string) {
		if (v === 'Not on rota' && edit.holds.length) return ask('status', v);
		leaving = null;
		void setField('status', v, leftWords('status', v));
	}
	// The box closes either way: with jobs after that day the question stands under the row instead.
	async function setUntil(v: string) {
		if (v && edit.holds.some((h) => h.date > v)) {
			ask('until', v);
			return true;
		}
		leaving = null;
		return setField('until', v, leftWords('until', v));
	}
	async function leave() {
		if (!leaving) return;
		const { field, value } = leaving;
		const extra = openThem && toOpen.length ? { openJobs: 'yes' } : undefined;
		if (await setField(field, value, leftWords(field, value), extra)) leaving = null;
	}

	const maxOptions = $derived([
		{ value: '', label: 'No limit' },
		...edit.choices.maxPerMonth.map((v) => ({ value: v, label: v }))
	]);
	const getsOptions = [
		{ value: '', label: 'While on the schedule' },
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

{#snippet goes()}
	{#if leaving}
		{@const now = leaving.field === 'status'}
		<div
			class="leave"
			transition:expand
			onintroend={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
		>
			<LeftBehind
				who={first}
				jobs={left}
				off={now}
				after={now ? '' : leaving.value}
				bind:open={openThem}
			/>
			<div class="acts">
				<Button type="button" busy={busy[leaving.field]} busyLabel="Saving" onclick={leave}>
					{now ? 'Take off' : 'Save'}
					{openThem && toOpen.length
						? `and open ${toOpen.length} ${toOpen.length === 1 ? 'job' : 'jobs'}`
						: now
							? 'the schedule'
							: 'the date'}
				</Button>
				<Button type="button" variant="quiet" onclick={() => (leaving = null)}>
					{now ? 'Keep on' : 'Leave it as it was'}
				</Button>
			</div>
		</div>
	{/if}
{/snippet}

{#each edit.teams as t (t.team)}
	<QuickRows title="{t.label} jobs">
		{#each t.jobs as j (j.job)}
			{@const g = progress(j)}
			{@const learning = g && level(j) === 'Training' && g.total ? g : null}
			{#snippet steps()}
				{#if learning}
					{learning.done} of {learning.total} steps{#if learning.next}. Next: {learning.next.title}
						{#if learning.next.leader && signOff && learning.av}
							<a href={signOffHref(rota, learning.job)}>Sign off</a>
						{/if}
					{/if}
				{/if}
			{/snippet}
			<QuickRow
				label={j.label}
				tile={{ icon: j.icon, hue: j.hue }}
				pick
				sub={learning ? steps : undefined}
			>
				<QuickPick
					options={levels(j)}
					value={level(j)}
					label="{first} on {j.label}"
					busy={busy[jobKey(j)]}
					onpick={(v) => setLevel(t.team, j, v)}
				/>
			</QuickRow>
		{/each}
	</QuickRows>
{/each}

{#if edit.roster || edit.creative !== null}
	<QuickRows title="Schedule">
		{#if edit.roster}
			<QuickRow label="On the schedule">
				<QuickPick
					options={ROSTER_STATUSES.map((v) => ({ value: v, label: STATUS_WORDS[v] }))}
					value={leaving?.field === 'status' ? 'Not on rota' : now('status')}
					label="{first} on the AV schedule"
					busy={busy.status}
					onpick={setStatus}
				/>
				{#snippet below()}
					{#if leaving?.field === 'status'}{@render goes()}{/if}
				{/snippet}
			</QuickRow>
			{#if email}
				<QuickRow label="Email">
					{#if edit.roster.email === null}
						<a class="kept" href="/admin/people/{encodeURIComponent(rota)}">
							On their full profile
						</a>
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
				</QuickRow>
			{/if}
			<QuickRow label="Services" id="{uid}-sv">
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
			</QuickRow>
			<QuickRow label="Most Sundays a month" id="{uid}-max">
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
			</QuickRow>
			<QuickRow label="Last Sunday">
				<QuickEdit
					type="date"
					value={now('until')}
					shown={now('until') ? fmtDay(now('until')) : undefined}
					label="{first}'s last Sunday on the schedule"
					empty="No end date"
					clearable
					onsave={setUntil}
				/>
				{#snippet below()}
					{#if leaving?.field === 'until'}{@render goes()}{/if}
				{/snippet}
			</QuickRow>
			<QuickRow label="Gets the weekly email" id="{uid}-gets">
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
								? `${first} will not get the weekly email.`
								: v
									? `${first} always gets the weekly email.`
									: `${first} gets the weekly email while on the schedule.`
						)}
				/>
			</QuickRow>
		{/if}
		{#if edit.creative !== null}
			<QuickRow label="On the Creative schedule">
				<Switch
					box
					checked={onCreative}
					label="{first} on the Creative schedule"
					disabled={busy.creative}
					onchange={setCreative}
				/>
			</QuickRow>
		{/if}
	</QuickRows>
{/if}

{#if edit.access}
	<QuickRows
		title="Teams and leading"
		aside={edit.access.admin ? 'Also an admin, set outside the hub' : undefined}
	>
		{#each edit.access.teams as t (t.team)}
			<QuickRow label={TEAM_LABELS[t.team]}>
				<QuickPick
					options={places(t)}
					value={place(t.team, t.place.place)}
					label="{first} on {TEAM_LABELS[t.team]}"
					busy={busy[`team:${t.team}`]}
					onpick={(v) => setPlace(t.team, v, place(t.team, t.place.place))}
				/>
			</QuickRow>
		{/each}
	</QuickRows>
{/if}

<style>
	p {
		margin: 0;
	}
	p,
	.kept {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.leave {
		display: grid;
		gap: var(--s-3);
		flex-basis: 100%;
		min-width: 0;
		scroll-margin-block: var(--s-4);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
