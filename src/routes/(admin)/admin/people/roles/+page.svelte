<script lang="ts">
	// Roles and access (rethought 2026-12-10, DESIGN.md "Roles and access"): ONE list, one row
	// per person, and every place they hold is changed on that row: a select per team (Not on
	// it, Member, Leader) and the extra access (Editor, Church staff, Pastor) in a menu. From 720px the
	// selects sit in the table; on a phone a tap on the person opens their sheet with the same
	// controls laid out one team a row. Every change saves at once through `?/set` and says so in
	// a toast with Undo (which sends the old value back). Someone off the rota is added from the
	// header. "What they see" is read only. Nothing is deleted: the history sits at the foot.
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { toast } from '#lib/toast.svelte.js';
	import {
		Badge,
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		FormLayout,
		ListRow,
		Menu,
		SettingRow,
		SettingsGroup,
		Sheet,
		Switch
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AccessSelect from '#lib/components/admin/AccessSelect.svelte';
	import RoleProblems from '#lib/components/admin/RoleProblems.svelte';
	import TeamPreview from '#lib/components/admin/TeamPreview.svelte';
	import EmailHolds from '#lib/components/admin/EmailHolds.svelte';
	import { HOLD_WORDS, TEAM_EMAILS, holdState, type HoldKind } from '#lib/email-holds.js';
	import type { EmailSetting } from '#lib/email-settings.js';
	import { tick } from 'svelte';
	import { ROLE_HELP_FIRST } from '#lib/capability-words.js';
	import { fmtAgo } from '#lib/admin-format.js';
	import { TEAM_IDS, TEAM_LABELS, type TeamId } from '#lib/teams.js';
	import type { AccessRow, ExtraRole, Place } from '#lib/server/access-screen.js';
	import type { PreviewResult } from '#lib/server/teams-screen.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The same list as EXTRA_ROLES in access-screen.ts (a server module, so not imported here).
	const EXTRA_ROLES = ['editor', 'viewer', 'pastor'] as const satisfies readonly ExtraRole[];
	const EXTRA_WORDS: Record<ExtraRole, string> = {
		editor: 'Editor',
		viewer: 'Church staff',
		pastor: 'Pastor'
	};
	const EXTRA_HELP: Record<ExtraRole, string> = {
		editor: ROLE_HELP_FIRST.editor,
		viewer: ROLE_HELP_FIRST.viewer,
		pastor: ROLE_HELP_FIRST.pastor
	};
	const LEGACY_WORDS: Record<string, string> = {
		worship: 'Worship team (old role)',
		worshipLead: 'Worship leader (old role)',
		creativeLead: 'Creative leader (old role)',
		youthCreator: 'Youth social member',
		youthApprover: 'Youth social leader'
	};
	const PLACE_WORDS: Record<Place, string> = {
		none: 'Not on it',
		member: 'Member',
		lead: 'Leader'
	};
	const teams = $derived(TEAM_IDS.filter((t) => data.youthOn || t !== 'youth'));
	const first = (n: string) => n.trim().split(/\s+/)[0] || n;
	const now = Date.now();
	const signedIn = (r: AccessRow) =>
		r.lastSignIn ? `Signed in ${fmtAgo(r.lastSignIn, now)}` : 'Not signed in yet';
	// A leader's email hold shows beside the sign-in line, so it is seen without opening the row.
	const heldOf = (r: AccessRow): HoldKind[] => data.holds[r.key] ?? [];
	const seen = (r: AccessRow) => {
		const h = holdState(heldOf(r));
		return h ? `${signedIn(r)} · ${HOLD_WORDS[h]}` : signedIn(r);
	};

	// ---- Finding someone: words and one filter ----
	type Filter = 'all' | 'leaders' | 'extra' | 'waiting' | 'off' | 'emails';
	let q = $state('');
	let filter = $state<Filter>('all');
	const leads = (r: AccessRow) => TEAM_IDS.some((t) => r.teams[t].place === 'lead');
	const FILTERS: { key: Filter; label: string; test: (r: AccessRow) => boolean }[] = [
		{ key: 'all', label: 'Everyone', test: () => true },
		{ key: 'leaders', label: 'Leaders', test: (r) => leads(r) || r.admin },
		{
			key: 'extra',
			label: 'Extra access',
			test: (r) => !!(EXTRA_ROLES.some((k) => r.extras[k]) || r.legacy.length)
		},
		{ key: 'waiting', label: 'Not signed in yet', test: (r) => !r.lastSignIn },
		{ key: 'off', label: 'Not on the rota', test: (r) => !r.onRota },
		{ key: 'emails', label: 'Emails off', test: (r) => heldOf(r).length > 0 }
	];
	const shown = $derived.by(() => {
		const words = q.trim().toLowerCase();
		const test = FILTERS.find((f) => f.key === filter)!.test;
		return data.rows.filter(
			(r) => test(r) && (!words || r.name.toLowerCase().includes(words) || r.email.includes(words))
		);
	});
	const countOf = (f: (typeof FILTERS)[number]) => data.rows.filter(f.test).length;

	// ---- Saving one change ----
	// `busy` holds "<key>|<field>" while that control saves, so only it waits.
	let busy = $state<string | null>(null);
	async function post(row: AccessRow, field: string, value: string): Promise<string> {
		const body = new FormData();
		body.set('who', row.key);
		body.set('name', row.name);
		body.set('field', field);
		body.set('value', value);
		const res = await fetch('?/set', {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const out = deserialize(await res.text());
		const msg =
			out.type === 'success' || out.type === 'failure'
				? (out.data as { message?: string } | undefined)?.message
				: undefined;
		if (out.type !== 'success') throw new Error(msg ?? 'That did not work. Try again.');
		return msg ?? 'Saved.';
	}
	async function change(row: AccessRow, field: string, value: string, before: string) {
		if (value === before) return;
		busy = `${row.key}|${field}`;
		try {
			const message = await post(row, field, value);
			await invalidateAll();
			toast.show({
				message,
				tone: 'ok',
				duration: 10000,
				// Undo is the same change the other way. A grant taken away comes back as a new one.
				undo: field === 'grant' ? undefined : () => redo(row, field, before)
			});
		} catch (e) {
			await invalidateAll();
			toast.show({ message: (e as Error).message, tone: 'error' });
		} finally {
			busy = null;
		}
	}
	async function redo(row: AccessRow, field: string, value: string) {
		const message = await post(row, field, value);
		await invalidateAll();
		toast.show({ message, tone: 'ok' });
	}
	const pickTeam = (row: AccessRow, team: TeamId) => (v: Place) =>
		change(row, team, v, row.teams[team].place);
	const setExtra = (row: AccessRow, role: ExtraRole, on: boolean) =>
		change(row, role, on ? 'on' : 'off', row.extras[role] ? 'on' : 'off');
	const extraWords = (r: AccessRow) =>
		EXTRA_ROLES.filter((k) => r.extras[k]).map((k) => EXTRA_WORDS[k]);

	// ---- Email holds: one switch saves at once, with Undo ----
	async function holdChange(row: AccessRow, kind: HoldKind, hold: boolean) {
		busy = `${row.key}|mail:${kind}`;
		try {
			const body = new FormData();
			body.set('who', row.key);
			body.set('kind', kind);
			body.set('hold', hold ? 'on' : 'off');
			const res = await fetch('?/emailHold', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const out = deserialize(await res.text());
			const msg =
				out.type === 'success' || out.type === 'failure'
					? (out.data as { message?: string } | undefined)?.message
					: undefined;
			if (out.type !== 'success') throw new Error(msg ?? 'That did not work. Try again.');
			await invalidateAll();
			toast.show({
				message: msg ?? 'Saved.',
				tone: 'ok',
				duration: 10000,
				undo: () => holdChange(row, kind, !hold)
			});
		} catch (e) {
			await invalidateAll();
			toast.show({ message: (e as Error).message, tone: 'error' });
		} finally {
			busy = null;
		}
	}
	// The emails their teams get (and leader alerts for a leader); everything for someone on no team.
	const kindsFor = (r: AccessRow): EmailSetting[] => {
		const on = TEAM_IDS.filter((t) => r.teams[t].place !== 'none');
		if (!on.length) return data.holdKinds;
		const mine = new Set<EmailSetting>(on.flatMap((t) => TEAM_EMAILS[t]));
		if (leads(r) || r.admin) mine.add('leaders');
		return data.holdKinds.filter((k) => mine.has(k) || heldOf(r).includes(k));
	};
	async function openEmails(r: AccessRow) {
		openPerson(r);
		await tick();
		document.getElementById('email-holds')?.scrollIntoView({ block: 'start' });
	}
	const mailBusy = (r: AccessRow) =>
		busy?.startsWith(`${r.key}|mail:`) ? busy.slice(`${r.key}|mail:`.length) : null;

	// ---- One person's sheet (a phone tap, or "Open" from the row menu) ----
	let openKey = $state<string | null>(null);
	let sheetOpen = $state(false);
	const person = $derived(data.rows.find((r) => r.key === openKey) ?? null);
	let view = $state<PreviewResult | null>(null);
	let viewing = $state(false);
	function openPerson(r: AccessRow) {
		openKey = r.key;
		view = null;
		sheetOpen = true;
	}
	async function showView(r: AccessRow) {
		viewing = true;
		const body = new FormData();
		body.set('who', r.key);
		const res = await fetch('?/preview', {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const out = deserialize(await res.text());
		view =
			out.type === 'success' ? ((out.data as { preview?: PreviewResult }).preview ?? null) : null;
		viewing = false;
		if (!view) toast.show({ message: 'That did not work. Reload the page.', tone: 'error' });
	}
	const summary = (r: AccessRow) =>
		[
			...TEAM_IDS.filter((t) => teams.includes(t) && r.teams[t].place !== 'none').map(
				(t) => `${TEAM_LABELS[t]} ${r.teams[t].place === 'lead' ? 'leader' : 'member'}`
			),
			...extraWords(r)
		].join(', ') || 'No team yet';

	let historyOpen = $state(false);

	// ---- Someone not on the rota ----
	let addOpen = $state(false);
	let addName = $state('');
	let addEmail = $state('');
	let addGive = $state('viewer');
	let adding = $state(false);
	const giveOptions = $derived([
		{ value: 'viewer', label: 'Church staff', group: 'Extra access' },
		{ value: 'editor', label: 'Editor', group: 'Extra access' },
		{ value: 'pastor', label: 'Pastor', group: 'Extra access' },
		...teams
			.filter((t) => t !== 'av')
			.flatMap((t) => [
				{ value: `${t}:member`, label: `${TEAM_LABELS[t]} member`, group: 'A team' },
				{ value: `${t}:lead`, label: `${TEAM_LABELS[t]} leader`, group: 'A team' }
			])
	]);
	const addDone = () => {
		adding = true;
		return async ({
			update,
			result
		}: {
			update: (o?: { reset?: boolean }) => Promise<void>;
			result: { type: string };
		}) => {
			await update({ reset: false });
			if (result.type === 'success') {
				toast.show({ message: form?.message ?? 'Added.', tone: 'ok' });
				addName = '';
				addEmail = '';
				addOpen = false;
			}
			adding = false;
		};
	};

	// ---- The table ----
	const columns = $derived<Column<AccessRow>[]>([
		{
			key: 'name',
			label: 'Person',
			type: 'person',
			role: 'primary',
			minWidth: '13rem',
			sub: (r) => (r.onRoster ? seen(r) : `${r.email} · ${seen(r)}`)
		},
		{
			key: 'summary',
			label: 'Access',
			type: 'text',
			role: 'secondary',
			phoneOnly: true,
			value: summary
		},
		...teams.map((t): Column<AccessRow> => ({
			key: `team-${t}`,
			label: TEAM_LABELS[t],
			type: 'custom',
			role: 'hide',
			minWidth: '10rem'
		})),
		{ key: 'extra', label: 'Extra access', type: 'custom', role: 'hide', minWidth: '11rem' }
	]);
</script>

<AdminHeader
	status={`${data.rows.length} ${data.rows.length === 1 ? 'person' : 'people'} can sign in`}
>
	{#snippet actions()}
		<span data-tour="role-add">
			<Button icon="plus" onclick={() => (addOpen = true)}>Add someone not on the rota</Button>
		</span>
	{/snippet}
</AdminHeader>

<div class="stack">
	<RoleProblems problems={data.problems} />

	<div class="measure">
		<Field
			label="Find someone"
			id="roles-q"
			type="search"
			icon="search"
			hideLabel
			placeholder="Find someone"
			autocomplete="off"
			bind:value={q}
		/>
	</div>
	<ChipRow label="Show">
		{#each FILTERS as f (f.key)}
			<Chip
				label={f.label}
				count={f.key === 'all' ? undefined : countOf(f)}
				selected={filter === f.key}
				onclick={() => (filter = f.key)}
			/>
		{/each}
	</ChipRow>

	<DataTable
		{columns}
		rows={shown}
		rowKey={(r) => r.key}
		caption="Roles and access"
		onrowclick={openPerson}
		phoneFacts={1}
	>
		{#snippet cell(r, col)}
			{#if col.key.startsWith('team-')}
				{@const t = col.key.slice(5) as TeamId}
				<AccessSelect
					place={r.teams[t]}
					who={r.name}
					teamLabel={TEAM_LABELS[t]}
					leaderAllowed={t !== 'av' || r.onRoster}
					busy={busy === `${r.key}|${t}`}
					onpick={pickTeam(r, t)}
				/>
			{:else if col.key === 'extra'}
				<span class="extra">
					<Menu
						label="Extra"
						value={[
							...(r.admin ? ['Admin'] : []),
							...extraWords(r),
							...r.legacy.map((g) => LEGACY_WORDS[g.role] ?? g.role)
						].join(', ') || 'None'}
						align="end"
						compact
						items={EXTRA_ROLES.map((k) => ({
							label: EXTRA_WORDS[k],
							selected: !!r.extras[k],
							onselect: () => setExtra(r, k, !r.extras[k])
						}))}
					/>
				</span>
			{/if}
		{/snippet}
		{#snippet rowActions(r)}
			<Menu
				icon="more"
				label="More for {r.name}"
				items={[
					{ label: 'Open their access', onselect: () => openPerson(r) },
					{ label: 'Their emails', onselect: () => openEmails(r) },
					{
						label: 'What they see',
						onselect: () => {
							openPerson(r);
							showView(r);
						}
					},
					...(r.onRoster
						? [{ label: 'Their profile', href: `/admin/people/${encodeURIComponent(r.name)}` }]
						: [])
				]}
			/>
		{/snippet}
		{#snippet empty()}
			<EmptyState title="Nobody matches" icon="team">
				Try fewer letters, or show everyone.
			</EmptyState>
		{/snippet}
	</DataTable>

	<p class="adm-muted measure-wide">
		Changes save straight away and can be undone. Team places from the rota (Training, the schedule,
		the Creative and band rotas) stay at Member at least. Admins come from a secret setting, so they
		change there. Nothing is deleted.
	</p>

	{#if data.ended.length}
		<div>
			<Button variant="quiet" onclick={() => (historyOpen = true)}>
				Taken away ({data.ended.length})
			</Button>
		</div>
	{/if}
</div>

<Sheet
	bind:open={sheetOpen}
	title={person ? `${person.name}` : 'Access'}
	subtitle={person ? (person.onRoster ? seen(person) : `${person.email} · ${seen(person)}`) : ''}
	size="tall"
	closeLabel="Done"
>
	{#if person}
		{@const p = person}
		<div class="stack">
			<SettingsGroup title="Teams">
				{#each teams as t (t)}
					<SettingRow
						label={TEAM_LABELS[t]}
						hint={p.teams[t].floor
							? `${p.teams[t].from.join('. ')}, so it stays at Member at least.`
							: t === 'av' && !p.onRoster
								? 'Only Roster people can lead AV.'
								: undefined}
					>
						<AccessSelect
							place={p.teams[t]}
							who={p.name}
							teamLabel={TEAM_LABELS[t]}
							leaderAllowed={t !== 'av' || p.onRoster}
							busy={busy === `${p.key}|${t}`}
							full
							onpick={pickTeam(p, t)}
						/>
					</SettingRow>
				{/each}
			</SettingsGroup>

			<SettingsGroup title="Extra access">
				{#each EXTRA_ROLES as k (k)}
					<SettingRow label={EXTRA_WORDS[k]} hint={EXTRA_HELP[k]}>
						<Switch
							box
							checked={!!p.extras[k]}
							label="{EXTRA_WORDS[k]} for {p.name}"
							disabled={busy === `${p.key}|${k}`}
							onchange={(on) => setExtra(p, k, on)}
						/>
					</SettingRow>
				{/each}
				{#each p.legacy as g (g.id)}
					<SettingRow
						label={LEGACY_WORDS[g.role] ?? g.role}
						hint="Given before teams existed. Use the team above instead."
					>
						<Button
							variant="quiet"
							disabled={busy === `${p.key}|grant`}
							onclick={() => change(p, 'grant', String(g.id), '')}
						>
							Take away
						</Button>
					</SettingRow>
				{/each}
				{#if p.admin}
					<SettingRow label="Admin" hint="Set in a secret setting, not here." inline>
						<Badge tone="info">Admin</Badge>
					</SettingRow>
				{/if}
			</SettingsGroup>

			<EmailHolds
				who={p.name}
				held={heldOf(p)}
				kinds={kindsFor(p)}
				busy={mailBusy(p)}
				onchange={(kind, hold) => holdChange(p, kind, hold)}
			/>

			<SettingsGroup title="What {first(p.name)} sees">
				{#if view}
					{#if view.ok}
						<TeamPreview name={view.name} preview={view.preview} />
					{:else}
						<p class="adm-muted" role="status">
							{first(p.name)} cannot sign in right now{view.reason === 'no-email'
								? ': their Roster row has no email address.'
								: ': they are not On rota, a leader or an admin, and have nothing that lets them in.'}
						</p>
					{/if}
				{:else}
					<SettingRow
						label="Their sidebar and phone bar"
						hint="Only shows. Nothing is sent or changed."
					>
						<Button variant="secondary" disabled={viewing} onclick={() => showView(p)}>Show</Button>
					</SettingRow>
				{/if}
			</SettingsGroup>
		</div>
	{:else}
		<p class="adm-muted">They are not on the list any more.</p>
	{/if}
</Sheet>

<Sheet bind:open={historyOpen} title="Taken away" subtitle="Kept as history; nothing is deleted.">
	<ul class="ui-list">
		{#each data.ended as g (g.id)}
			<ListRow
				title={g.name ?? g.email ?? ''}
				facts={[
					EXTRA_WORDS[g.role as ExtraRole] ?? LEGACY_WORDS[g.role] ?? g.role,
					`Given by ${g.grantedBy} ${fmtAgo(g.grantedAt, now)}`,
					`Taken away by ${g.revokedBy} ${fmtAgo(g.revokedAt!, now)}`
				]}
			/>
		{/each}
	</ul>
</Sheet>

<Sheet
	bind:open={addOpen}
	title="Add someone not on the rota"
	subtitle="Pastors, other church staff, band members"
	size="tall"
	dirty={!!(addName.trim() || addEmail.trim())}
	ondiscard={() => {
		addName = '';
		addEmail = '';
	}}
>
	<form method="POST" action="?/add" use:enhance={addDone}>
		<FormLayout
			lede="They sign in with this email address like everyone else: a link and a code by email."
		>
			<Field
				label="Their name"
				id="add-name"
				name="name"
				autocomplete="off"
				maxlength={80}
				required
				bind:value={addName}
			/>
			<Field
				label="Their email address"
				id="add-email"
				name="email"
				type="email"
				inputmode="email"
				autocomplete="off"
				required
				bind:value={addEmail}
			/>
			<Field
				type="select"
				label="Give them"
				id="add-give"
				name="give"
				hint="You can change this, and add more, on their row afterwards."
				bind:value={addGive}
				options={giveOptions}
			/>
			{#if form?.add && !form.ok && form.message}
				<p class="adm-problem" role="alert">{form.message}</p>
			{/if}
			{#snippet actions()}
				<Button type="submit" icon="check" disabled={adding || !addName.trim() || !addEmail.trim()}>
					Add them
				</Button>
			{/snippet}
		</FormLayout>
	</form>
</Sheet>

<style>
	.extra {
		display: grid;
	}
</style>
