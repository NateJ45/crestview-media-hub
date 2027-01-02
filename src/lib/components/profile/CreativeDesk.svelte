<script lang="ts">
	import { onMount } from 'svelte';
	// The Creative rota, the leaders' view of People (/my/team/people, step 11; it was
	// /admin/creative/people; docs/DESIGN.md "Creative leaders' desk"): one list of the Creative
	// rota, the same shape as the AV People list: a row per person with their email (this team
	// only), Sundays, Services and Most a month as plain words (Edit opens a sheet), and the Photo and Video marks
	// with a one-press "Mark learning / trained" (up only). Every change saves at once with a toast
	// (Undo where the writer can go back; a mark only goes up, so it has none). "Sign off" opens a
	// sheet. Adding is the header's one button. The page's own actions are the only writers.
	import { servicesInOrder } from '#lib/roster-edit.js';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import RowSelect from '#lib/components/admin/RowSelect.svelte';
	import {
		Button,
		Card,
		DataTable,
		EmptyState,
		Field,
		ListRow,
		SettingRow,
		SettingsGroup,
		Sheet,
		TrainingChip,
		type Column
	} from '#lib/components/ui/index.js';
	import { bandPost, say, ok } from '#lib/band-client.js';
	import { toast } from '#lib/toast.svelte.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { CreativeDesk } from '#lib/server/creative-people-route.js';

	let { desk: data }: { desk: CreativeDesk } = $props();
	type Person = (typeof data.people)[number];
	// The actions are this page's own, under names that cannot meet the directory's or the Roster's.
	const BASE = '/my/team/people';
	let editing = $state<string | null>(null);
	const editP = $derived(data.people.find((x) => x.rota === editing));
	let editOpen = $state(false);
	const edit = (p: { rota: string }) => {
		editing = p.rota;
		editOpen = true;
	};

	// Services and Most a month are the Roster's shared cells: only for someone not on the AV rota.
	const locked = (p: Person) => !data.canRoster || p.onAv;
	const opts = (list: string[]) => list.map((v) => ({ value: v, label: v }));
	const withCurrent = (list: string[], v: string) =>
		opts(!v || list.includes(v) ? list : [v, ...list]);
	const serviceOptions = (p: Person) =>
		withCurrent(servicesInOrder(data.choices.services), p.services);
	const maxOptions = (p: Person) => [
		{ value: '', label: 'Not said' },
		...withCurrent(data.choices.maxPerMonth, p.maxPerMonth).filter((o) => o.value)
	];

	const wish = (p: Person, services: string, maxPerMonth: string) => ({
		name: p.rota,
		services,
		maxPerMonth,
		expected_services: p.services,
		expected_maxPerMonth: p.maxPerMonth
	});
	const pickServices = (p: Person, v: string) =>
		say(async () => {
			await bandPost(BASE, 'creativeWishes', wish(p, v, p.maxPerMonth));
			ok(
				`${p.rota}: services ${v || 'not said'}.`,
				async () =>
					void (await bandPost(BASE, 'creativeWishes', {
						...wish(p, p.services, p.maxPerMonth),
						expected_services: v,
						expected_maxPerMonth: p.maxPerMonth
					}))
			);
		});
	const pickMax = (p: Person, v: string) =>
		say(async () => {
			await bandPost(BASE, 'creativeWishes', wish(p, p.services, v));
			ok(
				`${p.rota}: most ${v || 'not said'} a month.`,
				async () =>
					void (await bandPost(BASE, 'creativeWishes', {
						...wish(p, p.services, p.maxPerMonth),
						expected_services: p.services,
						expected_maxPerMonth: v
					}))
			);
		});
	const takeOff = (p: Person) =>
		say(async () => {
			await bandPost(BASE, 'creativeRota', { name: p.rota, on: 'no' });
			ok(
				`${p.rota} is off the Creative schedule.`,
				async () => void (await bandPost(BASE, 'creativeRota', { name: p.rota, on: 'yes' }))
			);
		});

	// On the team through Roles or a mark but not on Roster S: the same write "Add someone" makes.
	const putOn = (p: Person) =>
		say(async () => {
			await bandPost(BASE, 'creativeRota', { name: p.rota, on: 'yes' });
			ok(
				`${p.rota} is on the Creative schedule.`,
				async () => void (await bandPost(BASE, 'creativeRota', { name: p.rota, on: 'no' }))
			);
		});

	const levelOf = (v: string): 'trained' | 'learning' | 'none' => {
		const t = v.trim().toLowerCase();
		return t === 'trained' ? 'trained' : t.startsWith('training') ? 'learning' : 'none';
	};
	const levelWord = (mark: string) => (mark === 'Trained' ? 'trained' : 'learning');
	/** The next mark up from where it is: learning, then trained, then none. */
	const nextMark = (v: string) => {
		const l = levelOf(v);
		return l === 'none' ? 'Training' : l === 'learning' ? 'Trained' : null;
	};
	const markUp = (p: Person, m: Person['marks'][number], up: string) =>
		say(async () => {
			await bandPost(BASE, 'creativeMark', {
				name: p.rota,
				job: m.job,
				value: up,
				expected: m.level
			});
			toast.show({ message: `${p.rota}: ${m.label} ${levelWord(up)}.`, tone: 'ok' });
		});
	const seen = (id: number) =>
		say(async () => {
			await bandPost(BASE, 'creativeSeen', { id: String(id) });
			toast.show({ message: 'Marked as seen.', tone: 'ok' });
		});

	const sundays = (p: Person) =>
		[
			`${p.served} Sundays in the last year, ${p.ahead} ahead`,
			p.lastServed ? `last ${fmtDay(p.lastServed)}` : '',
			p.onAv ? 'also on the AV schedule' : '',
			// On the team through Roles or a Photo or Video mark, not the Creative rota itself.
			p.onRota ? '' : `on the team by ${p.why.map((w) => w.toLowerCase()).join(' and ')}`
		]
			.filter(Boolean)
			.join(', ');

	const columns: Column<Person>[] = [
		{
			key: 'rota',
			label: 'Person',
			type: 'person',
			sub: (p) => p.email || 'No email given',
			role: 'primary',
			minWidth: '12rem'
		},
		{
			key: 'sundays',
			label: 'Sundays',
			type: 'text',
			value: sundays,
			role: 'secondary',
			minWidth: '12rem'
		},
		{ key: 'services', label: 'Services', type: 'custom', role: 'hide', minWidth: '9rem' },
		{ key: 'max', label: 'Most a month', type: 'custom', role: 'hide', minWidth: '9rem' },
		{ key: 'marks', label: 'Marks', type: 'custom', role: 'detail', minWidth: '18rem' },
		{ key: 'act', label: 'Actions', type: 'actions' }
	];

	// Sign off: one sheet per person, a date and a button for each job with a step waiting.
	let signKey = $state('');
	let signOpen = $state(false);
	const signing = $derived(data.people.find((p) => p.rota === signKey));
	const canSign = (p: Person) => data.canEdit && p.marks.some((m) => m.signOff);
	const openSign = (p: Person) => {
		signKey = p.rota;
		signDate = data.signOffSunday;
		signOpen = true;
	};
	let signDate = $state('');
	const signOff = (p: Person, m: Person['marks'][number]) =>
		say(async () => {
			await bandPost(BASE, 'creativeSignOff', {
				name: p.rota,
				job: m.job,
				step: m.signOff?.stepId ?? '',
				sunday: signDate || data.signOffSunday
			});
			toast.show({ message: `${p.rota}: ${m.signOff?.title ?? 'step'} signed off.`, tone: 'ok' });
		});

	// Add someone: one pick from the AV Roster, or someone new for Creative only.
	let adding = $state(page.url.searchParams.get('add') === '1');
	let addName = $state('');
	const addPicked = async () => {
		if (!addName) return;
		const name = addName;
		await say(async () => {
			await bandPost(BASE, 'creativeRota', { name, on: 'yes' });
			ok(
				`${name} is on the Creative schedule.`,
				async () => void (await bandPost(BASE, 'creativeRota', { name, on: 'no' }))
			);
		});
		addName = '';
		adding = false;
	};
	const afterContact =
		() =>
		async ({
			result,
			update
		}: {
			result: { type: string; data?: { message?: string } };
			update: () => Promise<void>;
		}) => {
			await update();
			if (result.data?.message)
				toast.show({
					message: result.data.message,
					tone: result.type === 'success' ? 'ok' : 'error'
				});
			if (result.type === 'success') adding = false;
		};

	// The desk arrives after the page (streamed), so the browser could not go to a link's own place
	// (`#answers`, from the email about a form) by itself.
	onMount(() => {
		const at = page.url.hash.slice(1);
		if (at) document.getElementById(at)?.scrollIntoView({ block: 'start' });
	});
</script>

<div class="bar">
	<span class="meta">{data.people.length} on the Creative team</span>
	{#if data.canRoster}
		<Button type="button" icon="plus" onclick={() => (adding = true)}>Add someone</Button>
	{/if}
</div>

{#if data.answers.length}
	<!-- Check-in and training answers from Creative-only people, kept in the hub while it keeps
	     the Creative rota (the Sheet no longer takes them): creative-forms.ts. -->
	<div id="answers">
		<Card
			title="Answers sent in the hub"
			figure={`${data.answers.filter((a) => !a.seen).length} new`}
		>
			<ul class="ui-list">
				{#each data.answers as a (a.id)}
					<li class="stack">
						<div class="cluster">
							<strong>{a.person}</strong>
							<span class="meta">
								{a.kind === 'training' ? 'What they can do' : 'Check-in'}, {fmtDay(
									a.at.slice(0, 10)
								)}{a.seen ? ', seen' : ''}
							</span>
						</div>
						<ul class="meta">
							{#each a.lines as line, i (i)}<li>{line}</li>{/each}
						</ul>
						{#if !a.seen}
							<div>
								<Button type="button" size="sm" variant="quiet" onclick={() => seen(a.id)}>
									Seen
									<span class="visually-hidden">, answer from {a.person}</span>
								</Button>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</Card>
	</div>
{/if}

{#if data.people.length}
	<DataTable
		{columns}
		rows={data.people}
		rowKey={(p) => p.rota}
		caption="The Creative team"
		rowmenu={(p) => [
			[
				...(locked(p) ? [] : [{ label: 'Edit', icon: 'edit' as const, onselect: () => edit(p) }]),
				...(canSign(p)
					? [{ label: 'Sign off a step', icon: 'check' as const, onselect: () => openSign(p) }]
					: []),
				...(data.canRoster && p.onRota
					? [
							{
								label: 'Take off the Creative schedule',
								danger: true,
								onselect: () => takeOff(p)
							}
						]
					: []),
				...(data.canRoster && !p.onRota
					? [
							{
								label: 'Add to the Creative schedule',
								icon: 'plus' as const,
								onselect: () => putOn(p)
							}
						]
					: [])
			]
		]}
	>
		{#snippet cell(p: Person, c)}
			{#if c.key === 'services'}
				<span class:muted={!p.services}>{p.services || 'Not said'}</span>
			{:else if c.key === 'max'}
				<span class:muted={!p.maxPerMonth}>{p.maxPerMonth || 'Not said'}</span>
			{:else if c.key === 'marks'}
				<span class="cluster">
					{#each p.marks as m (m.job)}
						{@const up = nextMark(m.level)}
						<span class="cluster">
							<span>{m.label}</span>
							<TrainingChip level={levelOf(m.level)} />
							{#if data.canEdit && up && data.sheetJobs.includes(m.job)}
								<Button
									type="button"
									size="sm"
									variant="secondary"
									onclick={() => markUp(p, m, up)}
								>
									Mark {levelWord(up)}<span class="visually-hidden">, {p.rota}, {m.label}</span>
								</Button>
							{/if}
						</span>
					{/each}
				</span>
			{/if}
		{/snippet}
		{#snippet actions(p: Person)}
			{#if !locked(p)}
				<Button type="button" variant="quiet" size="sm" onclick={() => edit(p)}>
					Edit<span class="visually-hidden">, {p.rota}</span>
				</Button>
			{/if}
			{#if canSign(p)}
				<Button type="button" variant="quiet" size="sm" onclick={() => openSign(p)}>
					Sign off<span class="visually-hidden">, {p.rota}</span>
				</Button>
			{/if}
			{#if data.canRoster && p.onRota}
				<Button type="button" variant="quiet" size="sm" onclick={() => takeOff(p)}>
					Take off<span class="visually-hidden">, {p.rota}, off the Creative schedule</span>
				</Button>
			{:else if data.canRoster}
				<Button type="button" variant="secondary" size="sm" onclick={() => putOn(p)}>
					Add to the schedule<span class="visually-hidden">, {p.rota}, Creative</span>
				</Button>
			{/if}
		{/snippet}
	</DataTable>
{:else}
	<Card title="The Creative team">
		<EmptyState title="Nobody is on the Creative team yet" icon="team" kind="first">
			Add someone who is here already, or someone new for Creative only.
			{#snippet action()}
				{#if data.canRoster}
					<Button variant="secondary" icon="plus" onclick={() => (adding = true)}>
						Add someone
					</Button>
				{/if}
			{/snippet}
		</EmptyState>
	</Card>
{/if}

{#if data.offRoster.length}
	<Card title="On the team, not on the list yet">
		<p class="meta">
			Added to Creative by email address only, so they cannot be put on a Sunday yet. Add them with
			"Add someone" (someone new for Creative only).
		</p>
		<ul class="ui-list">
			{#each data.offRoster as o, i (o.name + i)}
				<ListRow title={o.name} meta="Creative team on Roles" />
			{/each}
		</ul>
	</Card>
{/if}

{#snippet editBody()}
	{#if editP}
		<SettingsGroup title="Their place">
			<SettingRow label="Services">
				<RowSelect
					wide
					value={editP.services}
					label="Services for {editP.rota}"
					options={serviceOptions(editP)}
					onpick={(v) => pickServices(editP, v)}
				/>
			</SettingRow>
			<SettingRow label="Most Sundays a month">
				<RowSelect
					value={editP.maxPerMonth}
					label="Most a month for {editP.rota}"
					options={maxOptions(editP)}
					onpick={(v) => pickMax(editP, v)}
				/>
			</SettingRow>
		</SettingsGroup>
	{/if}
{/snippet}

<Sheet
	bind:open={editOpen}
	title={editP ? `Edit ${editP.rota}` : 'Edit'}
	subtitle="Each change saves at once and can be undone."
	width="narrow"
	closeLabel="Done"
>
	{@render editBody()}
</Sheet>

<Sheet
	bind:open={signOpen}
	title={signing ? `Sign off, ${signing.rota}` : 'Sign off'}
	subtitle="A step they have done, on the Sunday you pick."
	width="narrow"
>
	{#if signing}
		{@const p = signing}
		<div class="stack">
			<Field type="date" id="so-date" label="Sunday" bind:value={signDate} />
			{#each p.marks.filter((m) => m.signOff) as m (m.job)}
				<div class="cluster">
					<span>{m.label}: {m.signOff?.title}</span>
					<Button type="button" size="sm" variant="secondary" onclick={() => signOff(p, m)}>
						Sign off
						<span class="visually-hidden">, {m.label}</span>
					</Button>
				</div>
			{/each}
		</div>
	{/if}
</Sheet>

{#if data.canRoster}
	<Sheet bind:open={adding} title="Add someone to the Creative schedule" width="narrow">
		<div class="stack">
			<Field
				type="select"
				id="add-name"
				label="Someone who is here already"
				bind:value={addName}
				options={[{ value: '', label: 'Choose a name' }, ...opts(data.others)]}
			/>
			<Button type="button" variant="secondary" disabled={!addName} onclick={addPicked}>
				Add to the Creative schedule
			</Button>
			<form method="POST" action="?/creativeContact" use:enhance={afterContact} class="stack">
				<h3 class="day">Someone new, Creative only</h3>
				<Field id="new-full" label="Full name" name="full" autocomplete="off" required />
				<Field id="new-email" label="Email" name="email" type="email" autocomplete="off" required />
				<Field
					id="new-rota"
					label="Name on the schedule"
					name="rota"
					autocomplete="off"
					hint="Leave blank for their first name"
				/>
				<Button type="submit" variant="secondary">Add to the Creative schedule</Button>
				<p class="meta">Kept in the hub. No phone number is asked for.</p>
			</form>
		</div>
	</Sheet>
{/if}

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
	}
	.meta,
	.muted {
		color: var(--ink3);
	}
	.meta {
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.day {
		margin: var(--s-4) 0 var(--s-1);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
</style>
