<script lang="ts">
	// Roles (admins only): who has a role beyond Media Team in one table, then ONE form at a
	// reading width: "Give someone a role" to a person on the Roster or someone off the rota
	// (church staff or worship team, by name and email), the role chosen from radio cards. Roles
	// from the Sheet show but change in the Sheet. Roles taken away stay listed, folded away.
	// Each row says when the person last signed in; people who have not signed in yet are their
	// own table, so a coordinator can see who still needs a nudge.
	import { enhance } from '$app/forms';
	import {
		Badge,
		Button,
		DataTable,
		EmptyState,
		Field,
		FormLayout,
		Segmented
	} from '#lib/components/ui/index.js';
	import RolePicker from '#lib/components/admin/RolePicker.svelte';
	import RoleProblems from '#lib/components/admin/RoleProblems.svelte';
	import TeamPicker from '#lib/components/admin/TeamPicker.svelte';
	import TeamPreview from '#lib/components/admin/TeamPreview.svelte';
	import TeamsTable from '#lib/components/admin/TeamsTable.svelte';
	import { TEAM_IDS, TEAM_LABELS, type TeamId, type TeamLevel } from '#lib/teams.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ROLE_WORDS = {
		editor: 'Editor',
		viewer: 'Church staff',
		worship: 'Worship team',
		worshipLead: 'Worship leader',
		creativeLead: 'Creative lead',
		youthCreator: 'Youth creator',
		youthApprover: 'Youth approver'
	} as const;
	const SHEET_WORDS = { admin: 'Admin', coordinator: 'Coordinator' } as const;
	type RoleKey = keyof typeof ROLE_WORDS;
	const ROLE_HELP: Record<RoleKey, string> = {
		editor:
			'Writes and publishes guides, checklists and the public pages. Adds pictures. Cannot change the rota or see the roster.',
		viewer:
			'Sees this Sunday, the gaps, training, the report and the guides. Cannot change anything.',
		worship:
			'The band and singers. Sees who is on the AV jobs this Sunday (first names), the order of service, the worship documents, worship news and the Band and booth guides and course. No contact details, no roster.',
		worshipLead:
			'The worship leader. Everything the Worship team sees, and posts worship news and edits the Band and booth guides. Cannot change anything else.',
		creativeLead:
			'Posts for the church on Instagram and Facebook. On the social desk: marks posts as posted, moves a post to next week and edits the social checklists, hooks and rules. Cannot change the rota.',
		youthCreator:
			'A student on the youth account. Adds ideas, makes posts and asks an adult for a check. Cannot approve, mark posted or take down. Sees nothing else.',
		youthApprover:
			'An adult on the youth account. Everything a youth creator does, plus approves a post, asks for a change, marks it posted, takes it down and edits the youth lists. Sees nothing else.'
	};
	// The two youth roles are offered only while the Youth account switch is on.
	const roleKeys = $derived(
		(Object.keys(ROLE_WORDS) as RoleKey[]).filter(
			(k) => data.youthOn || (k !== 'youthCreator' && k !== 'youthApprover')
		)
	);
	const roleOptions = $derived(
		roleKeys.map((k) => ({ value: k, label: ROLE_WORDS[k], help: ROLE_HELP[k] }))
	);

	type Grant = (typeof data.grants)[number];
	type Row = {
		key: string;
		name: string;
		sub: string;
		sheet?: keyof typeof SHEET_WORDS;
		paused: boolean;
		grants: Grant[];
		/** Last sign-in (ISO), or null when they never have. */
		signedIn: string | null;
	};

	const live = $derived(data.grants.filter((g) => !g.revokedAt));
	const ended = $derived(data.grants.filter((g) => g.revokedAt));
	const grantsOf = (rota: string) =>
		live.filter((g) => !g.offRota && g.name?.toLowerCase() === rota.toLowerCase());
	// Everyone on the Roster with any role beyond Media Team (Sheet roles first), then the
	// people off the rota, one row per email with all their roles.
	const rows = $derived.by<Row[]>(() => {
		const onRoster = data.people
			.filter((p) => p.sheet || grantsOf(p.rota).length)
			.sort((a, b) => Number(!a.sheet) - Number(!b.sheet) || a.rota.localeCompare(b.rota))
			.map((p) => ({
				key: p.rota,
				name: p.rota,
				sub: '',
				sheet: p.sheet ?? undefined,
				paused: !p.onRota,
				grants: grantsOf(p.rota),
				signedIn: p.lastSignIn
			}));
		// Grants for people on the Roster but not listed above (Not on rota and not a
		// coordinator, e.g. the worship leader or a pastor) get their own row too, so a grant
		// is never invisible and can always be taken away.
		const listed = new Set(data.people.map((p) => p.rota.toLowerCase()));
		const by = new Map<string, Row>();
		for (const g of live.filter((x) => x.offRota || !listed.has((x.name ?? '').toLowerCase()))) {
			const key = g.email ?? (g.offRota ? String(g.id) : `rota:${g.name ?? g.id}`);
			const row = by.get(key) ?? {
				key,
				name: g.name ?? g.email ?? '',
				sub: g.email ?? '',
				paused: !g.offRota,
				grants: [],
				signedIn: g.lastSignIn
			};
			row.grants.push(g);
			by.set(key, row);
		}
		return [...onRoster, ...[...by.values()].sort((a, b) => a.name.localeCompare(b.name))];
	});
	const signedRows = $derived(rows.filter((r) => r.signedIn));
	const waitingRows = $derived(rows.filter((r) => !r.signedIn));
	const now = Date.now();
	const columns: Column<Row>[] = [
		{ key: 'name', label: 'Person', type: 'person', sub: (r) => r.sub || null },
		{ key: 'roles', label: 'Roles', type: 'custom' },
		{
			key: 'seen',
			label: 'Last signed in',
			type: 'text',
			value: (r) => (r.signedIn ? fmtAgo(r.signedIn, now) : 'Not yet')
		},
		{
			key: 'given',
			label: 'Given',
			type: 'text',
			value: (r) => r.grants.map((g) => `By ${g.grantedBy} ${fmtAgo(g.grantedAt)}`).join('. ')
		}
	];
	const endedColumns: Column<Grant>[] = [
		{ key: 'who', label: 'Person', type: 'text', value: (g) => g.name ?? g.email ?? '' },
		{ key: 'role', label: 'Role', type: 'text', value: (g) => ROLE_WORDS[g.role] },
		{
			key: 'given',
			label: 'Given',
			type: 'text',
			value: (g) => `By ${g.grantedBy} ${fmtAgo(g.grantedAt)}`
		},
		{
			key: 'ended',
			label: 'Taken away',
			type: 'text',
			value: (g) => `By ${g.revokedBy} ${fmtAgo(g.revokedAt!)}`
		}
	];

	// Teams: the add form (a Roster person, or someone off the Roster by name and email), and
	// "What this person sees". Youth social shows only while the Youth account setting is on.
	const teamIds = $derived(TEAM_IDS.filter((t) => data.youthOn || t !== 'youth'));
	let tTeam = $state<TeamId>('creative');
	let tLevel = $state<TeamLevel>('member');
	let tMode = $state('roster');
	let tPerson = $state('');
	let tName = $state('');
	let tEmail = $state('');
	let seeWho = $state('');
	const seen = $derived(form?.view ? (form.preview ?? null) : null);
	const teamsDone = () => {
		busy = true;
		return async ({
			update,
			result
		}: {
			update: (o?: { reset?: boolean }) => Promise<void>;
			result: { type: string };
		}) => {
			await update({ reset: false });
			if (result.type === 'success') {
				tPerson = '';
				tName = '';
				tEmail = '';
			}
			busy = false;
		};
	};

	let person = $state('');
	let role = $state<RoleKey>('editor');
	let mode = $state('roster');
	let newName = $state('');
	let newEmail = $state('');
	let busy = $state(false);
	const done = () => {
		busy = true;
		return async ({
			update,
			result
		}: {
			update: (o?: { reset?: boolean }) => Promise<void>;
			result: { type: string };
		}) => {
			await update({ reset: false });
			// Clear the add form after a success; keep what was typed after a problem.
			if (result.type === 'success' && form?.add) {
				newName = '';
				newEmail = '';
			}
			busy = false;
		};
	};
</script>

<AdminHeader
	status={rows.length
		? `${rows.length} ${rows.length === 1 ? 'person has' : 'people have'} a role`
		: ''}
/>

<div class="stack">
	<RoleProblems problems={data.problems} />

	{#snippet roleCell(r: Row)}
		<span class="badges">
			{#if r.sheet}<Badge tone="info">{SHEET_WORDS[r.sheet]}</Badge>{/if}
			{#if r.paused}<Badge>Not on the rota just now</Badge>{/if}
			{#each r.grants as g (g.id)}
				<span class="granted">
					<Badge tone={g.role === 'editor' ? 'ok' : 'neutral'}>{ROLE_WORDS[g.role]}</Badge>
					<form method="POST" action="?/revoke" use:enhance={done}>
						<input type="hidden" name="id" value={g.id} />
						<Button type="submit" variant="quiet" disabled={busy}>
							Take away<span class="visually-hidden"> {ROLE_WORDS[g.role]} from {r.name}</span>
						</Button>
					</form>
				</span>
			{/each}
		</span>
	{/snippet}

	<DataTable
		{columns}
		rows={signedRows}
		rowKey={(r) => r.key}
		caption="Who has a role"
		captionHidden={waitingRows.length === 0}
	>
		{#snippet cell(r)}{@render roleCell(r)}{/snippet}
		{#snippet empty()}
			<EmptyState title="Nobody with a role has signed in yet" icon="team">
				Coordinators come from the Setup tab of the Sheet.
			</EmptyState>
		{/snippet}
	</DataTable>
	{#if waitingRows.length}
		<DataTable
			{columns}
			rows={waitingRows}
			rowKey={(r) => r.key}
			caption="Not signed in yet"
			captionHidden={false}
		>
			{#snippet cell(r)}{@render roleCell(r)}{/snippet}
		</DataTable>
	{/if}
	<p class="adm-muted measure-wide">
		Admin and Coordinator come from the Sheet (Setup tab) and the hub's settings, so change them
		there. A role given here only adds; it never takes away what the Sheet gives. Someone off the
		rota whose last role is taken away is signed out straight away.
	</p>

	<section class="stack" aria-labelledby="teams-h">
		<h2 id="teams-h">Teams</h2>
		<p class="adm-muted measure-wide">
			AV and Creative come from the Sheet: a Training mark, or a job on the schedule in the last 26
			weeks. Add someone to a team here to put them on it before the Sheet does, or to make them a
			lead. AV has no Lead: the coordinators are AV's leads.
		</p>
		<TeamsTable
			rows={data.teamRows}
			levelPicker
			empty="Nobody is on a team yet. Training marks and schedule jobs in the Sheet put people on AV and Creative."
		/>
		{#if form?.teams && form.message}
			<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
				{form.message}
			</p>
		{/if}

		<form method="POST" action="?/teamAdd" use:enhance={teamsDone}>
			<FormLayout wide title="Add someone to a team">
				<Segmented
					name="team-who-kind"
					legend="Who is joining"
					bind:value={tMode}
					options={[
						{ value: 'roster', label: 'On the Roster' },
						{ value: 'off', label: 'Not on the rota' }
					]}
				/>
				{#if tMode === 'roster'}
					<Field
						type="select"
						id="team-person"
						label="Who"
						name="person"
						bind:value={tPerson}
						required
						options={[{ value: '', label: 'Choose someone on the Roster' }, ...data.teamPeople]}
					/>
				{:else}
					<div class="form-row">
						<Field
							label="Their name"
							id="team-name"
							name="name"
							autocomplete="off"
							maxlength={80}
							required
							bind:value={tName}
						/>
						<Field
							label="Their email address"
							id="team-email"
							name="email"
							type="email"
							inputmode="email"
							autocomplete="off"
							required
							bind:value={tEmail}
						/>
					</div>
				{/if}
				<TeamPicker teams={teamIds} bind:team={tTeam} bind:level={tLevel} />
				{#snippet actions()}
					<Button
						type="submit"
						icon="check"
						disabled={busy || (tMode === 'roster' ? !tPerson : !tName.trim() || !tEmail.trim())}
					>
						Add to {TEAM_LABELS[tTeam]}
					</Button>
				{/snippet}
			</FormLayout>
		</form>

		<form method="POST" action="?/preview" use:enhance class="see">
			<FormLayout
				wide
				title="What this person sees"
				lede="Pick someone to see the sidebar and phone bar they get and what their roles let them do. It only shows; nothing is sent or changed."
			>
				<Field
					type="select"
					id="see-who"
					label="Who"
					name="who"
					bind:value={seeWho}
					required
					options={[{ value: '', label: 'Choose someone' }, ...data.previewPeople]}
				/>
				{#snippet actions()}
					<Button type="submit" variant="secondary" disabled={!seeWho}>Show their view</Button>
				{/snippet}
			</FormLayout>
		</form>
		{#if form?.view && form.message}
			<p class="adm-problem" role="alert">{form.message}</p>
		{/if}
		{#if seen}
			{#if seen.ok}
				<TeamPreview name={seen.name} preview={seen.preview} />
			{:else}
				<p class="adm-muted" role="status">
					{seen.name} cannot sign in right now{seen.reason === 'no-email'
						? ': their Roster row has no email address.'
						: ': they are not On rota, a coordinator or an admin, and have no role or team that lets them in.'}
				</p>
			{/if}
		{/if}
	</section>

	<form method="POST" action={mode === 'roster' ? '?/grant' : '?/add'} use:enhance={done}>
		<FormLayout
			tour="role-form"
			wide
			title="Give someone a role"
			lede={mode === 'roster'
				? undefined
				: 'For the pastors, other church staff and the worship team. They sign in with this email address the same way as everyone else: a link and a code by email.'}
		>
			<Segmented
				name="who-kind"
				legend="Who the role is for"
				bind:value={mode}
				options={[
					{ value: 'roster', label: 'On the Roster' },
					{ value: 'off', label: 'Not on the rota' }
				]}
			/>
			{#if mode === 'roster'}
				<Field
					type="select"
					id="role-person"
					label="Who"
					name="person"
					bind:value={person}
					required
					options={[
						{ value: '', label: 'Choose someone on the Roster' },
						...data.people.map((p) => ({ value: p.rota, label: p.rota }))
					]}
				/>
			{:else}
				<div class="form-row">
					<Field
						label="Their name"
						id="add-name"
						name="name"
						autocomplete="off"
						maxlength={80}
						required
						bind:value={newName}
					/>
					<Field
						label="Their email address"
						id="add-email"
						name="email"
						type="email"
						inputmode="email"
						autocomplete="off"
						required
						bind:value={newEmail}
					/>
				</div>
			{/if}
			<RolePicker options={roleOptions} bind:value={role} />
			{#if form?.message && !form.teams && !form.view}
				<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
					{form.message}
				</p>
			{/if}
			{#snippet actions()}
				<Button
					type="submit"
					icon="check"
					disabled={busy || (mode === 'roster' ? !person : !newName.trim() || !newEmail.trim())}
				>
					{mode === 'roster' ? 'Give this role' : 'Add and give this role'}
				</Button>
			{/snippet}
		</FormLayout>
	</form>

	{#if ended.length}
		<details class="taken">
			<summary>Roles taken away ({ended.length})</summary>
			<DataTable
				columns={endedColumns}
				rows={ended}
				rowKey={(g) => g.id}
				caption="Roles taken away"
				captionHidden={true}
			/>
		</details>
	{/if}
</div>

<style>
	.badges,
	.granted {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
	}
	.taken > summary {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink2);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.taken > summary:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.taken[open] > summary {
		margin-bottom: var(--s-3);
	}
</style>
