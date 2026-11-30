<script lang="ts">
	// Roles (admins only): who has a role beyond Media Team in one table, then two forms at a
	// reading width: give someone on the Roster a role, or add someone off the rota (church
	// staff or worship team) by name and email. Roles from the Sheet show but change in the Sheet. Roles taken
	// away stay listed below. Each row says when the person last signed in; people who have
	// not signed in yet are their own table, so a coordinator can see who still needs a nudge.
	import { enhance } from '$app/forms';
	import {
		Badge,
		Button,
		Card,
		DataTable,
		EmptyState,
		Field,
		FormLayout
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ROLE_WORDS = {
		editor: 'Editor',
		viewer: 'Church staff',
		worship: 'Worship team',
		worshipLead: 'Worship leader'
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
			'The worship leader. Everything the Worship team sees, and posts worship news and edits the Band and booth guides. Cannot change anything else.'
	};
	const roleOptions = (Object.keys(ROLE_WORDS) as RoleKey[]).map((k) => ({
		value: k,
		label: ROLE_WORDS[k]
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

	let person = $state('');
	let role = $state('editor');
	let newName = $state('');
	let newEmail = $state('');
	let newRole = $state('worship');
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
	{#if data.problems.length}
		<Card sem="roles" title="A coordinator cannot sign in yet">
			<ul class="problems">
				{#each data.problems as p (p)}
					<li class="adm-problem">{p}</li>
				{/each}
			</ul>
		</Card>
	{/if}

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

	<form method="POST" action="?/grant" use:enhance={done}>
		<FormLayout tour="role-form" wide title="Give someone a role">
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
			<Field
				type="select"
				id="role-pick"
				label="Which role"
				name="role"
				bind:value={role}
				options={roleOptions}
			/>
			<p class="adm-muted">{ROLE_HELP[role as RoleKey]}</p>
			{#if form?.message && !form.add}
				<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
					{form.message}
				</p>
			{/if}
			{#snippet actions()}
				<Button type="submit" icon="check" disabled={busy || !person}>Give this role</Button>
			{/snippet}
		</FormLayout>
	</form>

	<form method="POST" action="?/add" use:enhance={done}>
		<FormLayout
			wide
			title="Add someone who is not on the rota"
			lede="For the pastors, other church staff and the worship team. They sign in with this email address the same way as everyone else: a link and a code by email."
		>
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
			<Field
				type="select"
				id="add-role"
				label="Which role"
				name="role"
				bind:value={newRole}
				options={roleOptions}
			/>
			<p class="adm-muted">{ROLE_HELP[newRole as RoleKey]}</p>
			{#if form?.message && form.add}
				<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
					{form.message}
				</p>
			{/if}
			{#snippet actions()}
				<Button
					type="submit"
					variant="secondary"
					icon="check"
					disabled={busy || !newName.trim() || !newEmail.trim()}
				>
					Add and give this role
				</Button>
			{/snippet}
		</FormLayout>
	</form>

	{#if ended.length}
		<DataTable
			columns={endedColumns}
			rows={ended}
			rowKey={(g) => g.id}
			caption="Roles taken away"
			captionHidden={false}
		/>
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
	.problems {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-2);
	}
</style>
