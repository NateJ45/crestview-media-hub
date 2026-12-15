<script lang="ts">
	// Teams: the list, a sheet to add a team, a sheet to rename one, retire behind a confirm with
	// Undo after, and "Bring back" for a retired team. A new team starts with a name and a room;
	// give it leaders and members in Roles. It has no rota seats yet (docs/TEAMS-AS-DATA-AUDIT.md,
	// "What a hub-added team can and cannot do today"), and a retired team keeps everything.
	import { deserialize, enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		Button,
		Card,
		ConfirmSheet,
		Field,
		Hidden,
		ListRow,
		Sheet
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Team = PageProps['data']['teams'][number];

	const live = $derived(data.teams.filter((t) => !t.retired));
	const retired = $derived(data.teams.filter((t) => t.retired));

	let addOpen = $state(false);
	let addName = $state('');
	let addKey = $state('');
	// The short name follows the name until the person types in it themselves.
	let keyTouched = $state(false);
	const slug = (s: string) =>
		s
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 24);
	$effect(() => {
		if (!keyTouched) addKey = slug(addName);
	});

	let editing = $state<Team | null>(null);
	let editName = $state('');
	let editOpen = $state(false);
	let retiring = $state<Team | null>(null);
	let retireOpen = $state(false);

	let problem = $state('');
	let busy = $state('');

	function openAdd() {
		addName = '';
		addKey = '';
		keyTouched = false;
		problem = '';
		addOpen = true;
	}
	function openEdit(t: Team) {
		editing = t;
		editName = t.name;
		problem = '';
		editOpen = true;
	}
	function askRetire(t: Team) {
		retiring = t;
		retireOpen = true;
	}

	/** Post one of the page's actions without leaving the page; returns the words if it failed. */
	async function post(action: 'retire' | 'bringBack', key: string): Promise<string | null> {
		const body = new FormData();
		body.set('key', key);
		const res = await fetch(`?/${action}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const out = deserialize(await res.text());
		if (out.type === 'success') {
			await invalidateAll();
			return null;
		}
		return out.type === 'failure' && out.data && 'message' in out.data
			? String(out.data.message)
			: 'That did not work. Please try again.';
	}

	async function retire() {
		const t = retiring;
		if (!t) return;
		busy = `retire-${t.key}`;
		const failed = await post('retire', t.key);
		busy = '';
		retireOpen = false;
		if (failed) return toast.show({ message: failed, tone: 'error' });
		toast.show({
			message: `Retired ${t.name}. Its people lose its roles until you bring it back.`,
			tone: 'ok',
			undo: async () => {
				const bad = await post('bringBack', t.key);
				if (bad) throw new Error(bad);
			}
		});
	}

	async function bringBack(t: Team) {
		busy = `back-${t.key}`;
		const failed = await post('bringBack', t.key);
		busy = '';
		if (failed) return toast.show({ message: failed, tone: 'error' });
		toast.show({
			message: `Brought back ${t.name}.`,
			tone: 'ok',
			undo: async () => {
				const bad = await post('retire', t.key);
				if (bad) throw new Error(bad);
			}
		});
	}

	/** Add and rename: the sheet stays open with the words if the server says no. */
	const submit =
		(done: string): SubmitFunction =>
		() => {
			busy = 'form';
			problem = '';
			return async ({ result }) => {
				busy = '';
				if (result.type === 'success') {
					addOpen = false;
					editOpen = false;
					await invalidateAll();
					toast.show({ message: done, tone: 'ok' });
				} else if (result.type === 'failure') {
					problem = String(result.data?.message ?? 'That did not work.');
				} else {
					problem = 'That did not work. Please try again.';
				}
			};
		};
</script>

<AdminHeader
	back={data.back}
	status={`${live.length} ${live.length === 1 ? 'team' : 'teams'}${retired.length ? `, ${retired.length} retired` : ''}`}
	primary={{ label: 'Add a team', icon: 'plus', onclick: openAdd }}
/>

<div class="stack">
	<Card title="Teams" titleId="teams-live" figure={live.length} pad="flush">
		<ul class="ui-list" aria-labelledby="teams-live">
			{#each live as t (t.key)}
				<ListRow
					title={t.name}
					meta={t.builtIn ? 'Built in' : `Short name: ${t.key}`}
					onclick={() => openEdit(t)}
				>
					{#snippet action()}
						{#if !t.builtIn}
							<Button variant="quiet" size="sm" onclick={() => askRetire(t)}>
								Retire<span class="visually-hidden">: {t.name}</span>
							</Button>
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
					<ListRow title={t.name} meta="Everything is kept">
						{#snippet trailing()}
							<Button
								variant="secondary"
								size="sm"
								busy={busy === `back-${t.key}`}
								onclick={() => bringBack(t)}
							>
								Bring back<span class="visually-hidden">: {t.name}</span>
							</Button>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/if}

	<p class="adm-meta">
		A new team gets a chat room, and you give it leaders and members in Roles. It has no rota seats
		yet. Retiring a team keeps all of its rows; the four built-in teams cannot be retired.
	</p>
</div>

<Sheet bind:open={addOpen} title="Add a team" dirty={addName.trim().length > 0}>
	<form
		id="team-add"
		method="POST"
		action="?/add"
		class="stack"
		use:enhance={submit('Team added.')}
	>
		{#if problem}<Notice bad>{problem}</Notice>{/if}
		<Field
			id="team-name"
			label="Name"
			name="name"
			bind:value={addName}
			autocomplete="off"
			required
			data-autofocus
		/>
		<Field
			id="team-key"
			label="Short name"
			name="key"
			bind:value={addKey}
			oninput={() => (keyTouched = true)}
			autocomplete="off"
			required
			hint="Lower-case letters, digits and hyphens. It cannot be changed later."
		/>
	</form>
	{#snippet footer()}
		<Button type="submit" form="team-add" busy={busy === 'form'}>Add the team</Button>
	{/snippet}
</Sheet>

<Sheet
	bind:open={editOpen}
	title={editing ? `Rename ${editing.name}` : 'Rename'}
	subtitle={editing ? `Short name: ${editing.key}, which never changes` : undefined}
	dirty={!!editing && editName.trim() !== editing.name}
>
	{#if editing}
		<form
			id="team-rename"
			method="POST"
			action="?/rename"
			class="stack"
			use:enhance={submit('Renamed.')}
		>
			{#if problem}<Notice bad>{problem}</Notice>{/if}
			<Hidden fields={{ key: editing.key, workspaceName: editing.workspaceName }} />
			<Field
				id="team-rename-name"
				label="Name"
				name="name"
				bind:value={editName}
				autocomplete="off"
				required
				data-autofocus
			/>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="team-rename" busy={busy === 'form'}>Save</Button>
	{/snippet}
</Sheet>

<ConfirmSheet
	bind:open={retireOpen}
	title={retiring ? `Retire ${retiring.name}` : 'Retire team'}
	body="It leaves the menus and pickers, its people lose its roles, and its room becomes read only. Nothing is deleted, and Bring back puts it all back."
	confirmLabel="Retire"
	busy={busy.startsWith('retire-')}
	onconfirm={retire}
/>
