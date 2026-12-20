<script lang="ts">
	// The Band view of People (docs/DESIGN.md "Band desk"; it was /admin/worship/band/people): one list of the band, a row per person
	// with what they play, their most a month and their services. Most a month is picked on the
	// row; "Edit" opens a sheet (a phone's whole record) where each position is a select. Every
	// change saves at once with a toast and Undo (`band-client.ts`, the page's own actions over the
	// existing guarded writers). Adding is the header's one button. Emails are for the people who
	// run the band only.
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import RowSelect from '#lib/components/admin/RowSelect.svelte';
	import {
		Button,
		DataTable,
		EmptyState,
		Field,
		Sheet,
		type Column
	} from '#lib/components/ui/index.js';
	import { SKILL_LEVELS, SKILL_LABELS } from '#lib/band.js';
	import { putOnBand, setLevel, setPrefs, takeOffBand } from '#lib/band-client.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { BandPeopleDesk } from '#lib/server/band-people-route.js';

	let { desk }: { desk: BandPeopleDesk } = $props();
	type Member = (typeof desk.members)[number];

	const nameOf = (m: Member) => (m.guest ? m.label : m.rota);
	const levels = [
		{ value: '', label: 'Does not play this' },
		...SKILL_LEVELS.map((l) => ({ value: l, label: SKILL_LABELS[l] }))
	];
	const maxes = [
		{ value: '', label: 'No limit' },
		...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => ({ value: n, label: n }))
	];
	const posName = (id: string) => desk.positions.find((p) => p.id === id)?.name ?? 'Seat';
	const plays = (m: Member) =>
		desk.positions
			.filter((p) => m.skills[p.id])
			.map((p) => `${p.name} (${SKILL_LABELS[m.skills[p.id] as keyof typeof SKILL_LABELS]})`)
			.join(', ') || 'Not marked for anything yet';

	const prefsOf = (m: Member) => ({
		maxPerMonth: m.maxPerMonth,
		services: m.services,
		note: m.note
	});
	const pickMax = (m: Member, v: string) =>
		setPrefs(
			m.rota,
			prefsOf(m),
			{ ...prefsOf(m), maxPerMonth: v },
			v ? `${nameOf(m)}: most ${v} a month.` : `${nameOf(m)}: no limit a month.`
		);
	const pickLevel = (m: Member, positionId: string, to: string) =>
		setLevel(
			m.rota,
			(l) =>
				l
					? `${nameOf(m)}: ${posName(positionId)}, ${SKILL_LABELS[l as keyof typeof SKILL_LABELS]}.`
					: `${nameOf(m)} no longer plays ${posName(positionId)}.`,
			positionId,
			m.skills[positionId] ?? '',
			to
		);

	const columns: Column<Member>[] = [
		{
			key: 'rota',
			label: 'Person',
			type: 'person',
			value: nameOf,
			sub: (m) => (m.email ? `${m.full}, ${m.email}` : m.full),
			role: 'primary',
			minWidth: '12rem'
		},
		{
			key: 'plays',
			label: 'Plays or sings',
			type: 'text',
			value: plays,
			role: 'secondary',
			minWidth: '14rem'
		},
		{ key: 'max', label: 'Most a month', type: 'custom', role: 'hide', minWidth: '9rem' },
		{ key: 'services', label: 'Services', type: 'text', role: 'hide' },
		{ key: 'act', label: 'Actions', type: 'actions' }
	];

	// Edit sheet: the live member, so a save shows at once.
	let editKey = $state('');
	let editOpen = $state(false);
	const edit = $derived(desk.members.find((m) => m.rota === editKey));
	const openEdit = (m: Member) => {
		editKey = m.rota;
		editOpen = true;
	};

	// Add someone: one pick for a Roster or signed-in person, or a new person (the Roster's own add).
	let adding = $state(page.url.searchParams.get('add') === '1');
	let pickWho = $state('');
	const whoOptions = $derived([
		{ value: '', label: 'Pick a name' },
		...desk.others.map((o) => ({ value: o, label: o })),
		...desk.guestPicks.map((g) => ({ value: g.key, label: `${g.label}, signed in` }))
	]);
	const addPicked = async () => {
		if (!pickWho) return;
		const label = whoOptions.find((o) => o.value === pickWho)?.label.replace(/, signed in$/, '');
		await putOnBand(pickWho, label ?? 'They');
		pickWho = '';
		adding = false;
	};
	const afterInvite =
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
</script>

<div class="bar">
	<span class="adm-meta">{desk.members.length} on the band</span>
	<Button type="button" icon="plus" onclick={() => (adding = true)}>Add someone</Button>
</div>

{#if !desk.members.length}
	<EmptyState art="band" title="Nobody is on the band yet" icon="user-plus">
		Press Add someone, then say what they play or sing.
	</EmptyState>
{:else}
	<DataTable
		{columns}
		rows={desk.members}
		rowKey={(m) => m.rota}
		caption="The band"
		rowmenu={(m) => [
			[
				{ label: 'Edit', icon: 'edit', onselect: () => openEdit(m) },
				{
					label: 'Take off the band',
					danger: true,
					onselect: () => takeOffBand(m.rota, nameOf(m))
				}
			]
		]}
	>
		{#snippet cell(m: Member, c)}
			{#if c.key === 'max'}
				<RowSelect
					value={m.maxPerMonth}
					label="Most a month for {nameOf(m)}"
					options={maxes}
					onpick={(v) => pickMax(m, v)}
				/>
			{/if}
		{/snippet}
		{#snippet actions(m: Member)}
			<Button
				type="button"
				variant="secondary"
				size="sm"
				aria-label="Edit {nameOf(m)}"
				onclick={() => openEdit(m)}
			>
				Edit
			</Button>
		{/snippet}
	</DataTable>
{/if}

<Sheet
	bind:open={editOpen}
	title={edit ? nameOf(edit) : 'Band member'}
	subtitle={edit ? (edit.onAv ? 'Also on the AV rota' : undefined) : undefined}
>
	{#if edit}
		{@const m = edit}
		<div class="stack">
			{#each desk.positions as p (p.id)}
				<Field
					type="select"
					id={`lv-${m.rota}-${p.id}`}
					label={p.name}
					value={m.skills[p.id] ?? ''}
					options={levels}
					onchange={(e: Event) => pickLevel(m, p.id, (e.currentTarget as HTMLSelectElement).value)}
				/>
			{/each}
			<Field
				type="select"
				id={`max-${m.rota}`}
				label="Most a month"
				value={m.maxPerMonth}
				options={maxes}
				onchange={(e: Event) => pickMax(m, (e.currentTarget as HTMLSelectElement).value)}
			/>
			<Field
				id={`svc-${m.rota}`}
				label="Services"
				value={m.services}
				max={30}
				optional
				onchange={(e: Event) =>
					setPrefs(
						m.rota,
						prefsOf(m),
						{ ...prefsOf(m), services: (e.currentTarget as HTMLInputElement).value },
						`${nameOf(m)}: services saved.`
					)}
			/>
			<Field
				type="textarea"
				id={`note-${m.rota}`}
				label="Note"
				value={m.note}
				rows={2}
				max={200}
				optional
				onchange={(e: Event) =>
					setPrefs(
						m.rota,
						prefsOf(m),
						{ ...prefsOf(m), note: (e.currentTarget as HTMLTextAreaElement).value },
						`${nameOf(m)}: note saved.`
					)}
			/>
			<Button
				type="button"
				variant="quiet"
				onclick={() => {
					editOpen = false;
					takeOffBand(m.rota, nameOf(m));
				}}
			>
				Take off the band
			</Button>
		</div>
	{/if}
</Sheet>

<Sheet bind:open={adding} title="Add someone to the band" width="narrow">
	<div class="stack">
		<Field
			type="select"
			id="band-add"
			label="Someone already here"
			hint="From the Roster, or anyone on the Worship team, signed in yet or not."
			value={pickWho}
			options={whoOptions}
			onchange={(e: Event) => (pickWho = (e.currentTarget as HTMLSelectElement).value)}
		/>
		<Button type="button" variant="secondary" disabled={!pickWho} onclick={addPicked}>
			Add to the band
		</Button>
		<form method="POST" action="?/bandInvite" use:enhance={afterInvite} class="stack">
			<h3 class="band-draft-day">Someone new</h3>
			<Field id="band-name" name="name" label="Full name" max={80} />
			<Field
				type="email"
				id="band-email"
				name="email"
				label="Email"
				hint="They sign in with this address. They go on the Roster and the band, not the AV rota."
				max={200}
			/>
			<Button type="submit" variant="secondary">Add to the Roster and the band</Button>
		</form>
	</div>
</Sheet>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-block-end: var(--s-3);
	}
</style>
