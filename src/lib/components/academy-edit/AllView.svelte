<script lang="ts">
	// Everything a person may open on Academy editing, in one searchable list: the title, what kind
	// it is, where it stands and who changed it last. Each row opens its editor. The questions
	// waiting for a check are one row at the top. A kind the person may not open is not in the data,
	// so it is not in the list. The newest changes come first; items with no edit yet follow.
	import type { Snippet } from 'svelte';
	import { jobName, serviceName } from '#lib/catalog.js';
	import { LIBRARY_STATUS_WORDS } from '#lib/library.js';
	import { CONTENT_STATE } from '#lib/semantics.js';
	import { DataTable, EmptyState, Field, StatusChip, Toolbar } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { fmtAgo } from '#lib/admin-format.js';
	import type { PageData } from '../../../routes/(admin)/admin/wiki/$types.js';
	import { plural } from './words.js';

	let {
		data,
		lead
	}: {
		data: PageData;
		/** The page's kind menu, first in the toolbar. */
		lead: Snippet;
	} = $props();

	type Row = {
		key: string;
		title: string;
		kind: string;
		/** A `state-*` key from semantics.ts, or a word with a tone. */
		state?: string;
		label?: string;
		tone?: 'neutral' | 'ok' | 'warn';
		edited: string;
		at: string;
		href: string;
	};
	const by = (at: string | null | undefined, who: string | null | undefined) =>
		at && who ? `${fmtAgo(at)} by ${who}` : '';

	const items = $derived.by<Row[]>(() => {
		const out: Row[] = [];
		for (const r of data.rows ?? [])
			out.push({
				key: `guide:${r.page.id}`,
				title: r.page.title,
				kind: 'Guide',
				state: r.page.neverPublished
					? 'state-draft'
					: r.page.hasDraft
						? 'state-unpublished'
						: 'state-live',
				edited: by(r.page.updatedAt, r.page.updatedBy),
				at: r.page.updatedAt,
				href: `/admin/wiki/${r.page.id}`
			});
		for (const c of data.courses?.items ?? [])
			out.push({
				key: `course:${c.slug}`,
				title: c.title,
				kind: 'Course',
				state: CONTENT_STATE[c.state],
				edited: by(c.editedAt, c.editedBy),
				at: c.editedAt,
				href: `/admin/courses/${c.slug}`
			});
		for (const p of data.paths ?? [])
			out.push({
				key: `path:${p.job}`,
				title: `${p.label}: ${p.title}`,
				kind: 'Learning path',
				state:
					p.status === 'published'
						? p.hasChanges
							? 'state-unpublished'
							: 'state-live'
						: 'state-built-in',
				edited: by(p.updatedAt, p.updatedBy),
				at: p.updatedAt ?? '',
				href: `/admin/paths/${p.job}`
			});
		for (const c of data.slots ?? [])
			out.push({
				key: `checklist:${c.slug}`,
				title: `${jobName(c.role)}, ${serviceName(c.service)}`,
				kind: 'Checklist',
				state: CONTENT_STATE[c.state],
				edited: by(c.editedAt, c.editedBy),
				at: c.editedAt ?? '',
				href: `/admin/checklists/${c.slug}`
			});
		for (const d of data.documents?.docs ?? [])
			out.push({
				key: `document:${d.id}`,
				title: d.title,
				kind: 'Document',
				label: LIBRARY_STATUS_WORDS[d.status],
				tone: d.status === 'current' ? 'ok' : 'neutral',
				edited: by(d.updatedAt, d.updatedBy),
				at: d.updatedAt,
				href: `/admin/wiki/library/${d.id}`
			});
		for (const l of data.lists ?? [])
			out.push({
				key: `links:${l.key}`,
				title: l.title,
				kind: 'Training links',
				state: l.unpublished ? 'state-unpublished' : l.live ? 'state-live' : 'state-built-in',
				edited: by(l.at, l.by),
				at: l.at ?? '',
				href: `/admin/content/links/${l.key}`
			});
		return out.sort(
			(a, b) =>
				(a.at ? 0 : 1) - (b.at ? 0 : 1) ||
				b.at.localeCompare(a.at) ||
				a.title.localeCompare(b.title)
		);
	});

	const waiting = $derived(data.questions?.total ?? 0);
	const questionsRow = $derived<Row[]>(
		waiting
			? [
					{
						key: 'questions',
						title: 'Questions to check',
						kind: 'Questions',
						label: `${plural(waiting, 'question')} waiting`,
						tone: 'warn',
						edited: '',
						at: '',
						href: '/admin/wiki?kind=questions'
					}
				]
			: []
	);

	let query = $state('');
	const q = $derived(query.trim().toLowerCase());
	const rows = $derived(
		[...questionsRow, ...items].filter(
			(r) => !q || `${r.title} ${r.kind}`.toLowerCase().includes(q)
		)
	);
	const columns: Column<Row>[] = [
		{ key: 'title', label: 'Title', role: 'primary', minWidth: '16rem' },
		{ key: 'kind', label: 'Kind', role: 'secondary', minWidth: '9rem' },
		{
			key: 'state',
			label: 'Where it stands',
			type: 'custom',
			value: (r) => r.state ?? r.label ?? '',
			role: 'status',
			minWidth: '11rem'
		},
		{ key: 'edited', label: 'Last edited', role: 'meta', minWidth: '12rem' }
	];
</script>

<Toolbar tour="list-tools" label="Search Academy editing">
	{#snippet start()}
		{@render lead()}
	{/snippet}
	{#snippet search()}
		<Field
			label="Search everything"
			hideLabel
			id="ae-search"
			type="search"
			icon="search"
			placeholder="Search by title or kind"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

<DataTable
	{columns}
	{rows}
	rowKey={(r) => r.key}
	caption="Everything you can edit"
	href={(r) => r.href}
>
	{#snippet cell(r)}
		{#if r.state}
			<StatusChip state={r.state} variant="text" />
		{:else}
			<StatusChip label={r.label} tone={r.tone ?? 'neutral'} variant="text" />
		{/if}
	{/snippet}
	{#snippet empty()}
		{#if q}
			<EmptyState kind="filtered" title="Nothing matches" onclear={() => (query = '')}>
				Try fewer words, or pick one kind from the Show menu.
			</EmptyState>
		{:else}
			<EmptyState title="Nothing to edit yet" icon="book">
				Guides, courses and the rest appear here as they are made.
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>
