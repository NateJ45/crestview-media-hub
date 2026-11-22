<script lang="ts">
	// Roles (admins only): give someone on the rota an extra role, or take it away. The roles
	// from the Sheet show beside each name but change in the Sheet. Revoked roles stay listed.
	import { enhance } from '$app/forms';
	import { Badge, Button, Card, EmptyState } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ROLE_WORDS = { editor: 'Editor', viewer: 'Church staff' } as const;
	const SHEET_WORDS = { admin: 'Admin', coordinator: 'Coordinator' } as const;

	const live = $derived(data.grants.filter((g) => !g.revokedAt));
	const ended = $derived(data.grants.filter((g) => g.revokedAt));
	const grantsOf = (rota: string) =>
		live.filter((g) => g.name?.toLowerCase() === rota.toLowerCase());
	// Everyone with any role beyond Media Team, Sheet roles first.
	const withRoles = $derived(
		data.people
			.filter((p) => p.sheet || grantsOf(p.rota).length)
			.sort((a, b) => Number(!a.sheet) - Number(!b.sheet) || a.rota.localeCompare(b.rota))
	);
	// Email grants for someone not (or no longer) on the rota: kept visible, do nothing yet.
	const unmatched = $derived(live.filter((g) => !g.name));

	let person = $state('');
	let role = $state<'editor' | 'viewer'>('editor');
	let busy = $state(false);
	const done = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};
</script>

<AdminHeader />

<div class="dash">
	<Card class="s-5 m-12" title="Give someone a role">
		<form method="POST" action="?/grant" use:enhance={done} class="grant">
			<label class="lab" for="role-person">Who</label>
			<select id="role-person" name="person" class="adm-select pick" bind:value={person} required>
				<option value="" disabled>Choose someone on the rota</option>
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
						<span class="adm-muted">Reads the report and the guides. Cannot change anything.</span>
					</span>
				</label>
			</fieldset>

			<Button type="submit" size="lg" icon="check" disabled={busy || !person}>
				Give this role
			</Button>
			{#if form?.message}
				<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
					{form.message}
				</p>
			{/if}
		</form>
	</Card>

	<Card class="s-7 m-12" title="Who has a role" figure={withRoles.length}>
		{#if withRoles.length === 0}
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
				{#each unmatched as g (g.id)}
					<li class="row">
						<span class="name">{g.subject}</span>
						<span class="badges">
							<Badge tone="warn">{ROLE_WORDS[g.role]}, not on the rota</Badge>
						</span>
					</li>
				{/each}
			</ul>
		{/if}
		<p class="adm-muted note">
			Admin and Coordinator come from the Sheet (Setup tab) and the hub's settings, so change them
			there. A role given here only adds; it never takes away what the Sheet gives.
		</p>
	</Card>

	{#if ended.length}
		<Card class="s-12" title="Roles taken away">
			<ul class="people">
				{#each ended as g (g.id)}
					<li class="row">
						<span class="name">{g.name ?? g.subject}</span>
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
		border-color: var(--brand);
		background: var(--sf2);
	}
	.choice input {
		width: 24px;
		height: 24px;
		margin: 2px 0 0;
		accent-color: var(--brand);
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
</style>
