<script lang="ts">
	// All content: every editable thing in the hub, by where people see it. Each row is one
	// link to its own editor (no Edit button), with a state chip from the editors' own rules
	// ("Live", "Draft", "Scheduled", "Changes not published", never red: unpublished is not a
	// fault), its kind and who changed it last. One toolbar row above the first group (search
	// and a Status menu) narrows rows in place across the groups; what is in force shows as
	// removable chips with Clear and a count. A row shows its one-line description only while
	// searching (the deeper-pages pass, 2026-12-15); at rest it is the name, its state and who changed
	// it last. DESIGN.md "Lists and tables".
	import { Card, EmptyState, FilterBar, ListRow, StatusChip } from '#lib/components/ui/index.js';
	import { CHIP, narrow, STATUS_OPTIONS, type RowState } from '#lib/content-list.js';
	import ContentMap from '#lib/components/content/ContentMap.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import { page } from '$app/state';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// An editor (a grant, not a leader) gets one line on what they look after (flow audit 8).
	const editorOnly = $derived(
		(page.data.myRoles ?? []).includes('editor') &&
			!(page.data.myRoles ?? []).some((r: string) => r === 'coordinator' || r === 'admin')
	);

	let q = $state('');
	let status = $state<RowState | ''>('');

	const sems: Record<string, string> = {
		public: 'pages',
		booth: 'checklists',
		academy: 'academy',
		team: 'people',
		emails: 'emails',
		settings: 'hub-settings'
	};
	const last = (by: string | null, at: string | null) =>
		by && at
			? // Non-breaking spaces: the fact moves to the next line whole, never "Edited / by Pat".
				`Edited by ${by}, ${fmtAgo(at).replace(/^(Just|An|Yesterday)/, (w) => w.toLowerCase())}`.replace(
					/ /g,
					' '
				)
			: '';

	const shown = $derived(narrow(data.contentGroups, q, status));
	const count = $derived(shown.reduce((n, g) => n + g.rows.length, 0));
	const statusLabel = $derived(STATUS_OPTIONS.find((o) => o.value === status)?.label ?? '');
	const applied = $derived([
		...(q.trim() ? [{ key: 'q', label: `Search: ${q.trim()}`, onremove: () => (q = '') }] : []),
		...(status
			? [{ key: 'status', label: `Status: ${statusLabel}`, onremove: () => (status = '') }]
			: [])
	]);
	const clear = () => {
		q = '';
		status = '';
	};
</script>

<AdminHeader />

<div class="stack">
	{#if editorOnly}
		<p class="adm-meta">
			You look after the public site, its pictures and the guides. Pick anything below to change it.
		</p>
	{/if}
	<FilterBar
		label="Search and filter the content"
		searchLabel="Search all content"
		placeholder="Find a word or a page"
		bind:q
		filters={[
			{
				key: 'status',
				label: 'Status',
				any: 'Any status',
				value: status,
				options: STATUS_OPTIONS,
				onpick: (v) => (status = v as RowState | '')
			}
		]}
		{applied}
		onclear={clear}
		count={applied.length ? `${count} of ${data.contentTotal}` : undefined}
	/>

	{#if shown.length}
		<ContentMap>
			{#each shown as g (g.key)}
				<Card title={g.label} titleId="g-{g.key}" sem={sems[g.key]} pad="flush">
					<ul class="ui-list" aria-labelledby="g-{g.key}">
						{#each g.rows as r (r.id)}
							<ListRow
								title={r.name}
								href={r.href}
								facts={q.trim() ? [r.hint, last(r.by, r.at)] : [last(r.by, r.at)]}
							>
								{#snippet trailing()}
									{#if r.rowState}<StatusChip state={CHIP[r.rowState]} />{/if}
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				</Card>
			{/each}
		</ContentMap>
	{:else}
		<EmptyState title="Nothing matches" icon="search">
			Try other words, or clear the filters to see everything you can change.
		</EmptyState>
	{/if}
</div>
