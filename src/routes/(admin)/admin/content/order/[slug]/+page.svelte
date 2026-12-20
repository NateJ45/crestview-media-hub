<script lang="ts">
	// One service's usual order, as a list: each item has its part of the service, a title, a
	// kind and a short cue for every job. The preview draws it with the team's own cue tiles.
	// Publish makes it what the order page, This Sunday and the next live run use; Save draft
	// keeps a draft. Earlier versions can be brought back from the history, and "Use the
	// built-in list" archives the document (never deletes it).
	import { inTimeOrder } from '#lib/service-sort.js';
	import { serviceName } from '#lib/catalog.js';
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { FormLayout, Tabs } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import ListEditor from '#lib/components/content/ListEditor.svelte';
	import type { ListField } from '#lib/components/content/list-editor.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import OrderPreview from '#lib/components/content/previews/OrderPreview.svelte';
	import PreviewShell from '#lib/components/content/previews/PreviewShell.svelte';
	import { focusPreview } from '#lib/components/content/previews/preview-focus.js';
	import { afterAction, savedLine } from '#lib/editor/after-action.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { KINDS } from '#lib/content/order.js';
	import { JOB_NAMES } from '#lib/cue-grid.js';
	import { cueKey, newOrderItemId, ORDER_LIMITS, type OrderRow } from '#lib/order-doc.js';
	import { fmtAgo } from '../../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		field?: string;
		stale?: boolean;
		updatedAt?: string;
		restored?: boolean;
		problems?: Record<string, Record<string, string>>;
		rows?: OrderRow[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	const copy = (r: OrderRow[]): OrderRow[] => JSON.parse(JSON.stringify(r));
	let saved = $state(untrack(() => JSON.stringify(data.rows)));
	let rows = $state<OrderRow[]>(untrack(() => copy((form as FormShape)?.rows ?? data.rows)));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);
	let view = $state<'draft' | 'other'>('draft');

	// The service tabs reuse this screen: take the other service's order when the tab changes.
	let slug = untrack(() => data.slug);
	$effect(() => {
		if (data.slug === slug) return;
		slug = data.slug;
		untrack(() => {
			rows = copy(data.rows);
			saved = JSON.stringify(data.rows);
			base = data.doc?.updatedAt ?? '';
			note = '';
			view = 'draft';
		});
	});

	const archived = $derived(data.doc?.status === 'archived');
	const dirty = $derived(JSON.stringify(rows) !== saved);
	const guard = useUnsavedGuard(() => dirty);

	const doc = $derived(docState({ doc: data.doc, dirty }));
	const actions = $derived(barActions(doc.key, { hasPreview: true }));
	const savedText = $derived(
		data.doc ? savedLine(fmtAgo(data.doc.updatedAt), data.doc.updatedBy) : ''
	);

	// What the team sees when it is not the draft: the live order, else the built-in one.
	const other = $derived(
		archived || !data.live
			? { label: 'Built-in', rows: data.builtIn as OrderRow[] }
			: { label: 'Live', rows: data.live as OrderRow[] }
	);
	const differs = $derived(JSON.stringify(rows) !== JSON.stringify(other.rows));
	const shown = $derived(view === 'other' && differs ? other.rows : rows);

	const fields = $derived<ListField[]>([
		{
			key: 'section',
			label: 'Part of the service',
			type: 'text',
			required: true,
			max: ORDER_LIMITS.section,
			hint: 'The part of the service, like Gathering. Items next to each other with the same part are grouped.'
		},
		{
			key: 'title',
			label: 'Title',
			type: 'text',
			required: true,
			max: ORDER_LIMITS.title
		},
		{
			key: 'kind',
			label: 'Kind of item',
			type: 'select',
			required: true,
			options: KINDS.map((k) => ({ value: k.key, label: k.label }))
		},
		{
			key: 'length',
			label: 'Usual length',
			type: 'text',
			max: 8,
			hint: 'In minutes, like 4 or 4:30. A week planned from a document takes it when the document gives none.'
		},
		...data.jobs.map((j): ListField => ({
			key: cueKey(j),
			label: JOB_NAMES[j],
			type: 'text',
			max: ORDER_LIMITS.cue,
			hint: 'What this job does here. Leave empty for nothing.'
		}))
	]);

	const newItem = (): OrderRow => {
		const last = rows.filter((r) => !r.archived).at(-1);
		const row: OrderRow = {
			id: newOrderItemId(),
			section: last?.section ?? 'Gathering',
			title: '',
			kind: 'talk',
			length: ''
		};
		for (const j of data.jobs) row[cueKey(j)] = '';
		return row;
	};

	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(!archived && data.doc
			? [{ label: 'Use the built-in list', onselect: () => submitById('archive-form') }]
			: [])
	]);

	function openSave(live: boolean) {
		goLive = live;
		saveOpen = true;
	}
	// Unsaved changes go through the sheet (it asks what changed); saved changes publish at once.
	const publish = () => (dirty ? openSave(true) : submitById('pub-form'));

	const submit: SubmitFunction = ({ action, cancel, formData }) => {
		// Archive and restore would drop or replace the typed words: wait until they are saved or undone.
		if (dirty && (action.search.startsWith('?/archive') || action.search.startsWith('?/restore'))) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		// Set here rather than as hidden inputs (the list itself needs script anyway).
		formData.set('baseUpdatedAt', base);
		formData.set('publish', goLive ? '1' : '0');
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			const ok = await afterAction({
				result,
				update,
				refresh: () => invalidateAll(),
				onSuccess: (d) => {
					saveOpen = false;
					note = '';
					// The server may have given new items their permanent ids: show what it kept.
					rows = copy(data.rows);
					saved = JSON.stringify(data.rows);
					base = (d.updatedAt as string | undefined) ?? data.doc?.updatedAt ?? base;
					view = 'draft';
				}
			});
			// A problem with the note keeps the sheet open; a problem beside an item closes it.
			if (!ok) saveOpen = result.type === 'failure' && (result.data as FormShape)?.field === 'note';
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Built-in copy',
		save: 'Saved',
		publish: 'Published',
		restore: 'Brought back an older version',
		archive: 'Went back to the built-in',
		unarchive: 'Brought back'
	};
	const tabs = inTimeOrder(['Traditional', 'Contemporary']).map((s) => ({
		href: `/admin/content/order/${s.toLowerCase()}`,
		label: serviceName(s)
	}));
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="Usual order: {serviceName(data.service)}"
	back={{ href: '/admin/content', label: 'Website and words' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => openSave(false),
		onPublish: publish,
		preview: { onclick: () => focusPreview() },
		archived: archived
			? { label: 'Bring my list back', onclick: () => submitById('unarchive-form') }
			: undefined,
		menu,
		busy: submitting
	}}
>
	<EditorFrame
		state={{ label: doc.label, tone: doc.tone }}
		saved={data.doc ? savedText : ''}
		by={data.doc?.updatedBy ?? ''}
		published={data.doc?.published
			? { by: data.doc.published.by, when: fmtAgo(data.doc.published.at) }
			: null}
		visibility="The team sees this on the order page, the service page and in live runs. This week's order of worship, when it comes in, replaces it for that Sunday."
		label="About this order"
		previewWide
	>
		{#snippet preview()}
			<PreviewShell compare={differs ? other.label : undefined} bind:view>
				<OrderPreview rows={shown} jobs={data.jobs} service={data.service} />
			</PreviewShell>
		{/snippet}

		<Tabs items={tabs} current="/admin/content/order/{data.slug}" label="Service" />

		{#if refusal}<Notice bad>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action="?/save" use:enhance={submit}>
			<FormLayout wide>
				<ListEditor
					bind:items={rows}
					{fields}
					itemLabel={(i) => String(i.title ?? '')}
					{newItem}
					problems={f?.problems}
					name="rows"
					addLabel="Add an item"
					uid="order"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.field === 'note' ? f.message : null}
				id="order-note"
				kind="order"
				submitLabel={goLive ? 'Publish' : 'Save the draft'}
			/>
		</form>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit} hidden></form>
		<form id="unarchive-form" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
