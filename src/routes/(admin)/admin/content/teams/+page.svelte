<script lang="ts">
	// Teams: the list, a rename for each, retire or bring back, and a form to add one. A new team
	// starts with a name and a room; give it leaders and members in Roles. It has no rota seats
	// yet (docs/TEAMS-AS-DATA-AUDIT.md, slice 6), and a retired team keeps everything.
	import { enhance } from '$app/forms';
	import { Button, Card, Field, Hidden, ListRow } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state('');
	const run = (id: string) => () => {
		busy = id;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = '';
		};
	};
	const message = $derived(form && 'message' in form ? form.message : null);
	const live = $derived(data.teams.filter((t) => !t.retired));
	const retired = $derived(data.teams.filter((t) => t.retired));
</script>

<AdminHeader
	back={data.back}
	status={`${live.length} teams${retired.length ? `, ${retired.length} retired` : ''}`}
/>

<div class="stack">
	{#if message}<Notice bad>{message}</Notice>{/if}

	<Card title="Teams" titleId="teams-live" figure={live.length} pad="flush">
		<ul class="ui-list" aria-labelledby="teams-live">
			{#each live as t (t.key)}
				<ListRow title={t.name} meta={t.builtIn ? 'One of the first four' : `Short name: ${t.key}`}>
					{#snippet trailing()}
						<form
							method="POST"
							action="?/rename"
							use:enhance={run(`rename-${t.key}`)}
							class="inline"
						>
							<Hidden fields={{ key: t.key, workspaceName: t.workspaceName }} />
							<Field id={`name-${t.key}`} label="Name" name="name" value={t.name} required />
							<Button type="submit" size="sm" variant="secondary" busy={busy === `rename-${t.key}`}>
								Rename<span class="visually-hidden">: {t.name}</span>
							</Button>
						</form>
						{#if !t.builtIn}
							<form method="POST" action="?/retire" use:enhance={run(`retire-${t.key}`)}>
								<Hidden fields={{ key: t.key }} />
								<Button type="submit" size="sm" variant="quiet" busy={busy === `retire-${t.key}`}>
									Retire<span class="visually-hidden">: {t.name}</span>
								</Button>
							</form>
						{/if}
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	</Card>

	{#if retired.length}
		<Card title="Retired" titleId="teams-retired" figure={retired.length} pad="flush">
			<ul class="ui-list" aria-labelledby="teams-retired">
				{#each retired as t (t.key)}
					<ListRow title={t.name} meta="Everything is kept. Bring it back to use it again.">
						{#snippet trailing()}
							<form method="POST" action="?/bringBack" use:enhance={run(`back-${t.key}`)}>
								<Hidden fields={{ key: t.key }} />
								<Button type="submit" size="sm" busy={busy === `back-${t.key}`}>
									Bring back<span class="visually-hidden">: {t.name}</span>
								</Button>
							</form>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/if}

	<Card title="Add a team" titleId="teams-add">
		<form method="POST" action="?/add" use:enhance={run('add')} class="stack">
			<Field id="team-name" label="Name" name="name" autocomplete="off" required />
			<Field
				id="team-key"
				label="Short name"
				name="key"
				autocomplete="off"
				required
				hint="Lower-case letters, digits and hyphens. It cannot be changed later."
			/>
			<Button type="submit" busy={busy === 'add'}>Add the team</Button>
			<p class="adm-meta">
				A new team gets a chat room and its own people in Roles. It has no rota seats yet.
			</p>
		</form>
	</Card>
</div>
