<script lang="ts">
	// Website and words: every editable thing in the hub, by where people see it. A "Show" menu (read
	// from `?show=` here, never in the load) picks Everything, one of the four parts that were pages
	// of their own (Public pages, Job wording, Social lists, Brand kit) or one of the groups. Each row
	// is one link to its own editor (no Edit button), with a state chip ("Live", "Draft", "Scheduled",
	// "Changes not published", never red: unpublished is not a fault) and who changed it last. One
	// toolbar row above the first group (the Show menu, search and a Status menu) narrows rows in place;
	// what is in force shows as removable chips with Clear and a count. A row shows its one-line
	// description only while searching, or in a view of its own. DESIGN.md "Lists and tables".
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { EmptyState, FilterBar, ViewMenu } from '#lib/components/ui/index.js';
	import { narrow, STATUS_OPTIONS, type RowState } from '#lib/content-list.js';
	import {
		expandGroups,
		kindGroups,
		showOptions,
		SHOW_WORDS,
		WORD_KINDS,
		type ShowKey,
		type ShownRow,
		type WordKind
	} from '#lib/website-words.js';
	import { viewParam } from '#lib/view-param.js';
	import PagesView from '#lib/components/content/words/PagesView.svelte';
	import WordGroups from '#lib/components/content/words/WordGroups.svelte';
	import WordsOnPages from '#lib/components/content/words/WordsOnPages.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// An editor (a grant, not a leader) gets one line on what they look after (flow audit 8).
	const editorOnly = $derived(
		(page.data.myRoles ?? []).includes('editor') &&
			!(page.data.myRoles ?? []).some((r: string) => r === 'coordinator' || r === 'admin')
	);

	// The search is in the address when an editor's back link returns to it.
	let q = $state(untrack(() => page.url.searchParams.get('q') ?? ''));
	let said = $state<number | null>(0);
	let status = $state<RowState | ''>('');

	const sems: Record<string, string> = {
		public: 'pages',
		booth: 'checklists',
		academy: 'academy',
		team: 'people',
		emails: 'emails',
		settings: 'hub-settings'
	};

	const everything = $derived(
		expandGroups(
			data.contentGroups.map((g) => ({
				...g,
				rows: g.rows.map((r): ShownRow => r)
			})),
			data.wordRows
		)
	);
	const options = $derived(showOptions(everything, data.wordRows));
	const show = $derived(
		viewParam<ShowKey>(
			page.url,
			'show',
			options.map((o) => o.value),
			'all'
		)
	);
	const groups = $derived(
		show === 'all'
			? everything
			: WORD_KINDS.includes(show as WordKind)
				? kindGroups(show as WordKind, data.wordRows)
				: everything.filter((g) => g.key === show)
	);
	const ofKind = $derived(WORD_KINDS.includes(show as WordKind));
	const total = $derived(groups.reduce((n, g) => n + g.rows.length, 0));
	const shown = $derived(narrow(groups, q, status));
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
	const hrefOf = (k: ShowKey) => (k === 'all' ? '/admin/content' : `/admin/content?show=${k}`);
</script>

<AdminHeader />

{#snippet lead()}
	{#if options.length > 1}
		<ViewMenu
			options={options.map((o) => ({ value: o.value, label: o.label, count: o.count }))}
			value={show}
			onpick={(v) => goto(hrefOf(v as ShowKey), { reset: false })}
		/>
	{/if}
{/snippet}

<div class="stack">
	{#if editorOnly}
		<p class="adm-meta">
			You look after the public site, its pictures and the guides. Pick anything below to change it.
		</p>
	{/if}
	<FilterBar
		label="Search and filter the content"
		searchLabel="Search {SHOW_WORDS[show].toLowerCase()}"
		placeholder="Find a word or a page"
		{lead}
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
		count={applied.length
			? count || !said
				? `${count} of ${total}`
				: `${said} on the pages`
			: undefined}
	/>

	{#if page.data.canEditPages && !status}<WordsOnPages {q} bind:count={said} />{/if}

	{#if shown.length}
		{#if show === 'pages' && data.pageOutlines}
			<PagesView rows={shown[0].rows} outlines={data.pageOutlines} />
		{:else}
			<WordGroups groups={shown} searching={Boolean(q.trim())} detail={ofKind} {sems} />
		{/if}
	{:else if said === 0}
		<EmptyState title="Nothing matches" icon="search">
			Try other words, or clear the filters to see everything you can change.
		</EmptyState>
	{/if}
</div>
