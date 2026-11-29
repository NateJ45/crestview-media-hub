<script lang="ts">
	// Edit the First Sunday pack for one team.
	import PackEditor from '#lib/components/admin/PackEditor.svelte';
	import { Badge, Segmented } from '#lib/components/ui/index.js';
	import { goto } from '$app/navigation';
	import { TEAM_WORDS, type PackTeam } from '#lib/first-sunday.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader>
	{#snippet meta()}
		<Badge
			tone={data.doc.status === 'published' ? (data.doc.hasChanges ? 'warn' : 'ok') : 'neutral'}
			dot
		>
			{data.doc.status === 'published'
				? data.doc.hasChanges
					? 'Published, with changes not live yet'
					: 'Published'
				: 'Starting wording shows'}
		</Badge>
		<span class="adm-muted">Last edited by {data.doc.updatedBy}, {fmtAgo(data.doc.updatedAt)}</span>
	{/snippet}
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

{#if form?.message}
	<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
		{form.message}
	</p>
{/if}

{#key data.team}
	<PackEditor team={data.team} doc={data.doc} revisions={data.revisions} />
{/key}
