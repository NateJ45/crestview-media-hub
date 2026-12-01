<script lang="ts">
	// Edit the First Sunday pack for one team.
	import PackEditor from '#lib/components/admin/PackEditor.svelte';
	import { Segmented } from '#lib/components/ui/index.js';
	import { goto } from '$app/navigation';
	import { TEAM_WORDS, type PackTeam } from '#lib/first-sunday.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader>
	{#snippet actions()}
		<Segmented
			name="pack-team"
			legend="Which team"
			value={data.team}
			options={data.teams.map((t) => ({ value: t, label: TEAM_WORDS[t as PackTeam] }))}
			onchange={(t) => goto(`/admin/first-sunday?team=${t}`)}
		/>
	{/snippet}
</AdminHeader>

{#if form?.message && !form.ok}
	<p class="adm-problem" role="alert">
		{form.message}
	</p>
{/if}

{#key data.team}
	<PackEditor team={data.team} doc={data.doc} revisions={data.revisions} />
{/key}
