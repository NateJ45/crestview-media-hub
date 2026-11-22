<script lang="ts">
	// Roles (admins only): give someone on the Roster an extra role, add someone off the rota
	// (church staff) by name and email, or take a role away. The roles from the Sheet show
	// beside each name but change in the Sheet. Revoked roles stay listed.
	import { enhance } from '$app/forms';
	import { Badge, Button, Card, EmptyState, Field } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ROLE_WORDS = { editor: 'Editor', viewer: 'Church staff' } as const;
	const SHEET_WORDS = { admin: 'Admin', coordinator: 'Coordinator' } as const;

	const live = $derived(data.grants.filter((g) => !g.revokedAt));
	const ended = $derived(data.grants.filter((g) => g.revokedAt));
	const grantsOf = (rota: string) =>
		live.filter((g) => !g.offRota && g.name?.toLowerCase() === rota.toLowerCase());
	// Everyone on the Roster with any role beyond Media Team, Sheet roles first.
	const withRoles = $derived(
		data.people
			.filter((p) => p.sheet || grantsOf(p.rota).length)
			.sort((a, b) => Number(!a.sheet) - Number(!b.sheet) || a.rota.localeCompare(b.rota))
	);
	// People off the rota (church staff), one row per email with all their roles.
	const offRota = $derived.by(() => {
		const by = new Map<string, { email: string; name: string; grants: typeof live }>();
		for (const g of live.filter((x) => x.offRota)) {
			const key = g.email ?? String(g.id);
			const row = by.get(key) ?? {
				email: g.email ?? '',
				name: g.name ?? g.email ?? '',
				grants: []
			};
			row.grants.push(g);
			by.set(key, row);
		}
		return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
	});
	const total = $derived(withRoles.length + offRota.length);

	let person = $state('');
	let role = $state<'editor' | 'viewer'>('editor');
	let newName = $state('');
	let newEmail = $state('');
	let newRole = $state<'editor' | 'viewer'>('viewer');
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

<AdminHeader />

<div class="dash">
	{#if data.problems.length}
		<Card class="s-12" title="A coordinator cannot sign in yet">
			<ul class="problems">
				{#each data.problems as p (p)}
					<li class="adm-problem">{p}</li>
				{/each}
			</ul>
		</Card>
	{/if}

	<Card class="s-5 m-12" title="Give someone a role">
		<form method="POST" action="?/grant" use:enhance={done} class="grant">
			<label class="lab" for="role-person">Who</label>
			<select id="role-person" name="person" class="adm-select pick" bind:value={person} required>
				<option value="" disabled>Choose someone on the Roster</option>
				{#each data.people as p (p.rota)}
					<option value={p.rota}>{p.rota}</option>
				{/each}
			</select>

			<fieldset class="roles">
				<legend class="lab">Which role</legend>
				<label class="choice" class:on={role === 'editor'}>
					<input type="radio" name="role" value="editor" bind:group={role} />
					<span>
						<strong>Editor</strong>
						<span class="adm-muted">
							Writes and publishes guides, checklists and the public pages. Adds pictures. Cannot
							change the rota or see the roster.
						</span>
					</span>
				</label>
				<label class="choice" class:on={role === 'viewer'}>
					<input type="radio" name="role" value="viewer" bind:group={role} />
					<span>
						<strong>Church staff</strong>
						<span class="adm-muted">
							Sees this Sunday, the gaps, training, the report and the guides. Cannot change
							anything.
						</span>
					</span>
				</label>
			</fieldset>

			<Button type="submit" size="lg" icon="check" disabled={busy || !person}>
				Give this role
			</Button>
			{#if form?.message && !form.add}
				<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
					{form.message}
				</p>
			{/if}
		</form>
	</Card>

	<Card class="s-7 m-12" title="Who has a role" figure={total}>
		{#if total === 0}
			<EmptyState title="Nobody has a role yet" icon="team">
				Coordinators come from the Setup tab of the Sheet.
			</EmptyState>
		{:else}
			<ul class="people">
				{#each withRoles as p (p.rota)}
					<li class="row">
						<span class="name">{p.rota}</span>
						<span class="badges">
							{#if p.sheet}
								<Badge tone="info">{SHEET_WORDS[p.sheet]}</Badge>
							{/if}
							{#if !p.onRota}
								<Badge tone="neutral">Not on the rota just now</Badge>
							{/if}
							{#each grantsOf(p.rota) as g (g.id)}
								<span class="granted">
									<Badge tone={g.role === 'editor' ? 'ok' : 'neutral'}>{ROLE_WORDS[g.role]}</Badge>
									<form method="POST" action="?/revoke" use:enhance={done}>
										<input type="hidden" name="id" value={g.id} />
										<button class="adm-btn take" type="submit" disabled={busy}>
											Take away<span class="visually-hidden">
												{ROLE_WORDS[g.role]} from {p.rota}
											</span>
										</button>
									</form>
								</span>
							{/each}
						</span>
						{#each grantsOf(p.rota) as g (g.id)}
							<span class="meta">Given by {g.grantedBy} {fmtAgo(g.grantedAt)}</span>
						{/each}
					</li>
				{/each}
				{#each offRota as o (o.email)}
					<li class="row">
						<span class="who">
							<span class="name">{o.name}</span>
							<span class="mail">{o.email}</span>
						</span>
						<span class="badges">
							{#each o.grants as g (g.id)}
								<span class="granted">
									<Badge tone={g.role === 'editor' ? 'ok' : 'neutral'}>{ROLE_WORDS[g.role]}</Badge>
									<form method="POST" action="?/revoke" use:enhance={done}>
										<input type="hidden" name="id" value={g.id} />
										<button class="adm-btn take" type="submit" disabled={busy}>
											Take away<span class="visually-hidden">
												{ROLE_WORDS[g.role]} from {o.name}
											</span>
										</button>
									</form>
								</span>
							{/each}
						</span>
						{#each o.grants as g (g.id)}
							<span class="meta">
								Not on the rota. Given by {g.grantedBy}
								{fmtAgo(g.grantedAt)}
							</span>
						{/each}
					</li>
				{/each}
			</ul>
		{/if}
		<p class="adm-muted note">
			Admin and Coordinator come from the Sheet (Setup tab) and the hub's settings, so change them
			there. A role given here only adds; it never takes away what the Sheet gives. Someone off the
			rota whose last role is taken away is signed out straight away.
		</p>
	</Card>

	<Card class="s-12" title="Add someone who is not on the rota">
		<form method="POST" action="?/add" use:enhance={done} class="grant">
			<p class="adm-muted lede">
				For the pastors and other church staff. They sign in with this email address the same way as
				everyone else: a link and a code by email.
			</p>
			<div class="pair">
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
			<fieldset class="roles two">
				<legend class="lab">Which role</legend>
				<label class="choice" class:on={newRole === 'viewer'}>
					<input type="radio" name="role" value="viewer" bind:group={newRole} />
					<span>
						<strong>Church staff</strong>
						<span class="adm-muted">
							Sees this Sunday, the gaps, training and the guides. Cannot change anything or see
							anyone's contact details.
						</span>
					</span>
				</label>
				<label class="choice" class:on={newRole === 'editor'}>
					<input type="radio" name="role" value="editor" bind:group={newRole} />
					<span>
						<strong>Editor</strong>
						<span class="adm-muted">
							Writes and publishes guides, checklists and the public pages. Cannot change the rota.
						</span>
					</span>
				</label>
			</fieldset>
			<div>
				<Button
					type="submit"
					size="lg"
					icon="check"
					disabled={busy || !newName.trim() || !newEmail.trim()}
				>
					Add and give this role
				</Button>
			</div>
			{#if form?.message && form.add}
				<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
					{form.message}
				</p>
			{/if}
		</form>
	</Card>

	{#if ended.length}
		<Card class="s-12" title="Roles taken away">
			<ul class="people">
				{#each ended as g (g.id)}
					<li class="row">
						<span class="name">{g.name ?? g.email}</span>
						<span class="meta">
							{ROLE_WORDS[g.role]}: given by {g.grantedBy}
							{fmtAgo(g.grantedAt)}, taken away by
							{g.revokedBy}
							{fmtAgo(g.revokedAt!)}
						</span>
					</li>
				{/each}
			</ul>
		</Card>
	{/if}
</div>

<style>
	.grant {
		display: grid;
		gap: var(--s-4);
	}
	.lab {
		font-weight: 700;
		color: var(--ink);
		padding: 0;
	}
	.pick {
		width: 100%;
		min-height: 52px;
	}
	.roles {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	.choice {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
		padding: var(--s-4);
		border: 2px solid var(--line);
		border-radius: var(--r-md);
		cursor: pointer;
		transition:
			border-color var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press);
	}
	.choice:hover {
		background: var(--sf2);
	}
	.choice.on {
		border-color: var(--acc);
		background: var(--sf2);
	}
	.choice input {
		width: 24px;
		height: 24px;
		margin: 2px 0 0;
		accent-color: var(--acc);
		flex: none;
	}
	.choice > span {
		display: grid;
		gap: var(--s-1);
	}
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) 0;
		border-top: 1px solid var(--line);
	}
	.row:first-child {
		border-top: 0;
	}
	.name {
		font-weight: 700;
		min-width: 8rem;
		overflow-wrap: anywhere;
	}
	.who {
		display: grid;
		min-width: 8rem;
	}
	.mail {
		color: var(--ink3);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-left: auto;
	}
	.granted {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.take {
		min-height: 44px;
	}
	.meta {
		flex-basis: 100%;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.note {
		margin: var(--s-4) 0 0;
	}
	.problems {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.lede {
		margin: 0;
		max-width: 60ch;
	}
	.pair {
		display: grid;
		gap: var(--s-4);
	}
	@media (min-width: 720px) {
		.pair,
		.roles.two {
			grid-template-columns: 1fr 1fr;
		}
		.roles.two legend {
			grid-column: 1 / -1;
		}
	}
</style>
