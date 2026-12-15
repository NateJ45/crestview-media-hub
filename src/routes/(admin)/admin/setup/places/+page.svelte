<script lang="ts">
	// Who's on, for a team added in the hub (docs/DESIGN.md "Rota setup"): each team's places by date.
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import { toast } from '#lib/toast.svelte.js';
	import { Hidden, SectionHeader } from '#lib/components/ui/index.js';
	import TeamPlaces from '#lib/components/admin/TeamPlaces.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const edits = new CellEdits();

	// "Add a place" is a menu, so the choice is posted through one hidden form.
	let form = $state<HTMLFormElement>();
	let want = $state({ id: '', seat: '' });
	let busy = $state('');
	async function add(id: string, seat: string) {
		if (busy) return;
		want = { id, seat };
		await tick();
		form?.requestSubmit();
	}
</script>

<AdminHeader back={{ href: '/admin/setup/jobs', label: 'Jobs' }} hideTabs />

<form
	bind:this={form}
	method="POST"
	action="?/seat"
	hidden
	use:enhance={() => {
		busy = want.id;
		return async ({ result, update }) => {
			busy = '';
			if (result.type !== 'success')
				toast.show({
					message: String(
						('data' in result && result.data?.message) || 'Could not add it. Try again.'
					),
					tone: 'error'
				});
			await update({ reset: false });
		};
	}}
>
	<Hidden fields={want} />
</form>

{#each data.teams as t (t.team)}
	{#if data.teams.length > 1}<SectionHeader title={t.name} />{/if}
	<TeamPlaces team={t} {edits} {busy} {add} />
{/each}
