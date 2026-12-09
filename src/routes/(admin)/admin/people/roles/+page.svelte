<script lang="ts">
	// Roles (admins only): who has a role beyond Media Team in one table, then ONE form at a
	// reading width: "Give someone a role" to a person on the Roster or someone off the rota
	// (church staff or worship team, by name and email), the role chosen from radio cards. Roles
	// from the Sheet show but change in the Sheet. Roles taken away stay listed, folded away.
	// Each row says when the person last signed in; people who have not signed in yet are their
	// own table, so a coordinator can see who still needs a nudge.
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { rise } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import { ROLE_HELP_FIRST, rolePreview } from '#lib/capability-words.js';
	import {
		Badge,
		Button,
		Card,
		DataTable,
		EmptyState,
		Field,
		FormLayout,
		ListRow,
		SectionHeader,
		Segmented,
		Sheet
	} from '#lib/components/ui/index.js';
	import RolePicker from '#lib/components/admin/RolePicker.svelte';
	import RoleProblems from '#lib/components/admin/RoleProblems.svelte';
	import TeamPicker from '#lib/components/admin/TeamPicker.svelte';
	import TeamPreview from '#lib/components/admin/TeamPreview.svelte';
	import TeamsMatrix from '#lib/components/admin/TeamsMatrix.svelte';
	import type { PreviewResult } from '#lib/server/teams-screen.js';
	import { tick } from 'svelte';
	import { TEAM_IDS, TEAM_LABELS, type TeamId, type TeamLevel } from '#lib/teams.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import RolesDesk from '#lib/components/admin/RolesDesk.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// AV leaders (Setup C10 in the hub, av-access.ts): read only until the AV rota moves to the hub.
	let leaderPick = $state('');
	const leaderOptions = $derived([
		{ value: '', label: 'Choose someone on the Roster' },
		...data.avLeaders.choices
			.filter((n) => !data.avLeaders.leaders.some((l) => l.rota.toLowerCase() === n.toLowerCase()))
			.map((n) => ({ value: n, label: n }))
	]);
	const check = $derived(data.avLeaders.check);

	const ROLE_WORDS = {
		editor: 'Editor',
		viewer: 'Church staff',
		worship: 'Worship team',
		worshipLead: 'Worship leader',
		creativeLead: 'Creative leader',
		youthCreator: 'Youth creator',
		youthApprover: 'Youth approver'
	} as const;
	const SHEET_WORDS = { admin: 'Admin', coordinator: 'AV leader' } as const;
	type RoleKey = keyof typeof ROLE_WORDS;
	// The first sentence of help comes from capability-words.ts, so it can never name what the
	// role does not give. The "This role sees" panel under the chosen card adds the rest.
	const ROLE_HELP = { editor: ROLE_HELP_FIRST.editor, viewer: ROLE_HELP_FIRST.viewer };
	// Only Editor and Church staff are given here. The worship, Creative and youth roles are
	// given through Teams (below); old rows of them still show in the table until archived.
	const roleKeys = ['editor', 'viewer'] as const satisfies readonly RoleKey[];
	const roleOptions = roleKeys.map((k) => ({
		value: k,
		label: ROLE_WORDS[k],
		help: ROLE_HELP[k]
	}));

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
		{ key: 'roles', label: 'Roles', type: 'custom', minWidth: '17rem' },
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
	let seeForm = $state<HTMLFormElement>();
	// The last preview stays on screen while other forms are used.
	let seen = $state<PreviewResult | null>(null);
	$effect(() => {
		if (form?.view && form.preview) seen = form.preview;
	});
	const toResult = async () => {
		await tick();
		const h = document.getElementById('see-result');
		h?.scrollIntoView({
			block: 'start',
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
		});
		h?.focus({ preventScroll: true });
	};
	const seeDone =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			await toResult();
		};
	// A row's Preview button fills the picker and asks, so the table and the picker agree.
	const showPerson = async (key: string) => {
		seeWho = key;
		await tick();
		seeForm?.requestSubmit();
	};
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
	let role = $state<(typeof roleKeys)[number]>('editor');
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
			if (result.type === 'success') giveOpen = false;
			busy = false;
		};
	};

	// The phone's "Give a role" sheet; from 1280px the same form sits in the right column.
	let giveOpen = $state(false);
	const discardGive = () => {
		newName = '';
		newEmail = '';
	};
	const rolePanel = (v: (typeof roleKeys)[number]) => rolePreview(v);

	// "Take away" asks nothing: it reads in a toast with Undo. The undo is a NEW grant through the
	// page's own ?/grant (a Roster person) or ?/add (someone off the rota, matched by email), with
	// the row's own data. A taken-away row is never brought back. The email stays in this closure:
	// it is already in the page's data and goes nowhere else (not the toast, the DOM or a log).
	const NO_LONGER: Record<RoleKey, string> = {
		editor: 'an Editor',
		viewer: 'Church staff',
		worship: 'on the Worship team',
		worshipLead: 'the Worship leader',
		creativeLead: 'the Creative leader',
		youthCreator: 'a youth creator',
		youthApprover: 'a youth approver'
	};
	const firstName = (n: string) => n.trim().split(/\s+/)[0] || 'This person';
	async function regrant(g: Grant) {
		const body = new FormData();
		body.set('role', g.role);
		let action = '?/grant';
		if (g.offRota) {
			action = '?/add';
			body.set('name', g.name ?? '');
			body.set('email', g.email ?? '');
		} else {
			body.set('person', g.name ?? '');
		}
		const res = await fetch(action, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const out = deserialize(await res.text());
		if (out.type !== 'success') {
			const msg = out.type === 'failure' ? (out.data as { message?: string })?.message : undefined;
			throw new Error(msg ?? 'That did not work. Try again.');
		}
		await invalidateAll();
		toast.show({ message: `${firstName(g.name ?? '')} is ${NO_LONGER[g.role]} again`, tone: 'ok' });
	}
	const takeAway = (g: Grant) => () => {
		busy = true;
		return async ({
			update,
			result
		}: {
			update: (o?: { reset?: boolean }) => Promise<void>;
			result: { type: string };
		}) => {
			if (result.type === 'success') {
				await invalidateAll();
				toast.show({
					message: `${firstName(g.name ?? '')} is no longer ${NO_LONGER[g.role]}`,
					tone: 'info',
					duration: 10000,
					undo: () => regrant(g)
				});
			} else {
				await update({ reset: false });
			}
			busy = false;
		};
	};
</script>

<AdminHeader
	status={rows.length
		? `${rows.length} ${rows.length === 1 ? 'person has' : 'people have'} a role`
		: ''}
>
	{#snippet actions()}
		<span class="give-open">
			<Button icon="plus" onclick={() => (giveOpen = true)}>Give a role</Button>
		</span>
	{/snippet}
</AdminHeader>

<div class="stack">
	{#snippet roleCell(r: Row)}
		<span class="badges">
			{#if r.sheet}<Badge tone="info">{SHEET_WORDS[r.sheet]}</Badge>{/if}
			{#if r.paused}<Badge>Not on the rota just now</Badge>{/if}
			{#each r.grants as g (g.id)}
				<span class="granted">
					<Badge tone={g.role === 'editor' ? 'ok' : 'neutral'}>{ROLE_WORDS[g.role]}</Badge>
					<form method="POST" action="?/revoke" use:enhance={takeAway(g)}>
						<input type="hidden" name="id" value={g.id} />
						<Button type="submit" variant="quiet" disabled={busy}>
							Take away<span class="visually-hidden"> {ROLE_WORDS[g.role]} from {r.name}</span>
						</Button>
					</form>
				</span>
			{/each}
		</span>
	{/snippet}

	{#snippet giveForm(p: 'wide' | 'sheet')}
		<form
			method="POST"
			id="give-form-{p}"
			action={mode === 'roster' ? '?/grant' : '?/add'}
			use:enhance={done}
		>
			<FormLayout
				tour={p === 'wide' ? 'role-form' : undefined}
				sticky={p === 'sheet'}
				wide
				lede={mode === 'roster'
					? undefined
					: 'For the pastors, other church staff and the worship team. They sign in with this email address the same way as everyone else: a link and a code by email.'}
			>
				<Segmented
					name="who-kind-{p}"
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
						id="{p}-role-person"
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
							id="{p}-add-name"
							name="name"
							autocomplete="off"
							maxlength={80}
							required
							bind:value={newName}
						/>
						<Field
							label="Their email address"
							id="{p}-add-email"
							name="email"
							type="email"
							inputmode="email"
							autocomplete="off"
							required
							bind:value={newEmail}
						/>
					</div>
				{/if}
				<RolePicker name="role" options={roleOptions} bind:value={role} previewFor={rolePanel} />
				<p class="adm-muted">
					The Worship team, Worship leader, Creative leader and youth roles are given in the Teams
					card below.
				</p>
				{#if form?.message && !form.teams && !form.view && !form.leaders}
					<p
						class={form.ok ? 'adm-saved' : 'adm-problem'}
						role={form.ok ? 'status' : 'alert'}
						in:rise={{ duration: 160, y: 4 }}
					>
						{form.message}
					</p>
				{/if}
				{#snippet actions()}
					<Button
						type="submit"
						icon="check"
						disabled={busy || (mode === 'roster' ? !person : !newName.trim() || !newEmail.trim())}
					>
						{p === 'sheet'
							? 'Give the role'
							: mode === 'roster'
								? 'Give this role'
								: 'Add and give this role'}
					</Button>
				{/snippet}
			</FormLayout>
		</form>
	{/snippet}

	<RolesDesk label="Give someone a role">
		<!-- Beside the tall form, not above it: the list side carries the notices too. -->
		<RoleProblems problems={data.problems} />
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
					Leaders come from the Setup tab of the Sheet.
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
			Roles only add: take one away at any time, nothing is deleted. Admin and Leader come from the
			Sheet (Setup tab) and the hub's settings, so change them there. Someone off the rota whose
			last role is taken away is signed out straight away.
		</p>
		{#snippet aside()}
			<Card title="Give someone a role">
				{@render giveForm('wide')}
			</Card>
		{/snippet}
	</RolesDesk>

	<Card title="AV leaders" class="measure-wide">
		<p class="adm-muted">
			{#if data.avLeaders.hubOn}
				AV leaders may sign in whatever their Roster status. Only admins change this list.
			{:else}
				Copied from the Setup tab of the Sheet (cell C10) every few minutes. Change them there until
				the AV rota moves to the hub.
			{/if}
		</p>
		{#if data.avLeaders.leaders.length}
			<ul class="ui-list">
				{#each data.avLeaders.leaders as l (l.id)}
					<ListRow title={l.rota}>
						{#snippet trailing()}
							{#if data.avLeaders.hubOn}
								<form method="POST" action="?/leaderRemove" use:enhance>
									<Button
										type="submit"
										variant="quiet"
										size="sm"
										name="id"
										value={String(l.id)}
										aria-label="Take {l.rota} off the AV leaders"
									>
										Take off
									</Button>
								</form>
							{/if}
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{:else}
			<p class="adm-muted">No AV leaders on the list yet.</p>
		{/if}
		{#if data.avLeaders.hubOn}
			<form method="POST" action="?/leaderAdd" use:enhance>
				<FormLayout>
					<Field
						type="select"
						id="leader-person"
						label="Add an AV leader"
						name="person"
						bind:value={leaderPick}
						required
						options={leaderOptions}
					/>
					<Button type="submit">Add</Button>
				</FormLayout>
			</form>
		{/if}
		{#if form?.leaders && form.message}
			<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
				{form.message}
			</p>
		{/if}
		{#if check}
			<p class="adm-muted">
				Sign-in check: {check.checked} names, {check.differ === 0
					? 'the hub and the Sheet agree on every one'
					: `${check.differ} answer differently in the hub`}. Checked {fmtAgo(check.checkedAt)}.
			</p>
		{/if}
	</Card>

	<section class="stack" aria-labelledby="teams-h">
		<SectionHeader
			id="teams-h"
			fill
			title="Teams"
			count={data.teamRows.length}
			lede="AV and Creative come from the Sheet: a Training mark, or a job on the schedule in the last 26 weeks. Those carry a Sheet mark and change in the Sheet. Add someone here to put them on a team before the Sheet does, or to make them a lead. AV has no Lead: the leaders are AV's leads."
		/>
		<TeamsMatrix
			rows={data.teamRows}
			teams={teamIds}
			levelPicker
			onpreview={showPerson}
			emptyWords="Nobody is on a team yet. Training marks and schedule jobs in the Sheet put people on AV and Creative."
		/>
		{#if form?.teams && form.message}
			<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
				{form.message}
			</p>
		{/if}

		<div class="dash">
			<Card class="s-6 m-12" title="Add someone to a team">
				<form method="POST" action="?/teamAdd" use:enhance={teamsDone}>
					<FormLayout wide>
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
			</Card>

			<Card class="s-6 m-12" title="What this person sees">
				<form
					method="POST"
					action="?/preview"
					bind:this={seeForm}
					use:enhance={seeDone}
					class="see"
				>
					<FormLayout
						wide
						lede="Press Preview on anyone in the table, or pick them here, to see the sidebar and phone bar they get and what their roles let them do. It only shows; nothing is sent or changed."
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
			</Card>

			{#if seen}
				<Card
					class="s-12 m-12"
					title={seen.ok ? `${seen.name} sees` : `${seen.name} cannot sign in`}
					titleId="see-result"
				>
					{#if seen.ok}
						<TeamPreview name={seen.name} preview={seen.preview} />
					{:else}
						<p class="adm-muted" role="status">
							{seen.name} cannot sign in right now{seen.reason === 'no-email'
								? ': their Roster row has no email address.'
								: ': they are not On rota, a leader or an admin, and have no role or team that lets them in.'}
						</p>
					{/if}
				</Card>
			{/if}
		</div>
	</section>

	<Sheet
		bind:open={giveOpen}
		title="Give someone a role"
		size="tall"
		dirty={mode === 'off' && !!(newName.trim() || newEmail.trim())}
		ondiscard={discardGive}
	>
		{@render giveForm('sheet')}
	</Sheet>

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
		border-radius: var(--r-sm);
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
