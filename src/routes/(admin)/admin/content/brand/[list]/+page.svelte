<script lang="ts">
	// One social desk list, edited with the shared ListEditor inside EditorFrame. Save draft keeps a
	// draft (readers still see the published list); Publish makes it live. The code list is the
	// starting point until someone saves, and the fallback if a saved list is ever invalid, so no
	// screen goes empty. Earlier versions come back from the history; "Use the built-in lines"
	// archives, never deletes.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { FormLayout, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import BrandFilesView from '#lib/components/brand/BrandFilesView.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import ListEditor from '#lib/components/content/ListEditor.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { afterAction, savedLine } from '#lib/editor/after-action.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { brandList, type BrandItem } from '#lib/brand.js';
	import { fmtAgo } from '../../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		problems?: Record<string, Record<string, string>>;
		updatedAt?: string;
		restored?: boolean;
		items?: BrandItem[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const def = $derived(brandList(data.list.key)!);
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	let items = $state<BrandItem[]>(
		untrack(
			() => ((form as FormShape)?.items as BrandItem[] | undefined) ?? (data.items as BrandItem[])
		)
	);
	let saved = $state(untrack(() => JSON.stringify(data.items)));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let publishing = $state(false);
	let submitting = $state(false);

	const archived = $derived(data.doc?.status === 'archived');
	const dirty = $derived(JSON.stringify(items) !== saved);
	const guard = useUnsavedGuard(() => dirty);

	const doc = $derived(docState({ doc: data.doc, dirty }));
	const actions = $derived(barActions(doc.key, { hasPreview: false }));
	const savedText = $derived(
		data.doc ? savedLine(fmtAgo(data.doc.updatedAt), data.doc.updatedBy) : ''
	);

	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(!archived && data.doc
			? [{ label: 'Use the built-in lines', onselect: () => submitById('archive-form') }]
			: [])
	]);

	const newItem = (): BrandItem => ({
		id: globalThis.crypto.randomUUID(),
		...Object.fromEntries(
			data.list.fields.map((fl) => [fl.key, fl.type === 'checkbox' ? false : ''])
		)
	});

	function ask(publish: boolean) {
		publishing = publish;
		saveOpen = true;
	}
	// Unsaved changes go through the sheet (it asks what changed); saved changes publish at once.
	const publish = () => (dirty ? ask(true) : submitById('pub-form'));

	const submit: SubmitFunction = ({ action, cancel }) => {
		// Archive and restore would drop or replace the typed words: wait until they are saved or undone.
		if (dirty && (action.search.startsWith('?/archive') || action.search.startsWith('?/restore'))) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		const plainSave = action.search === '?/save';
		return async ({ result, update }) => {
			submitting = false;
			const ok = await afterAction({
				result,
				update,
				refresh: () => invalidateAll(),
				onSuccess: (d) => {
					saveOpen = false;
					note = '';
					// A plain save keeps what is typed; every other action shows the fresh list.
					if (!plainSave) items = JSON.parse(JSON.stringify(data.items)) as BrandItem[];
					saved = JSON.stringify(plainSave ? items : data.items);
					base = (d.updatedAt as string | undefined) ?? data.doc?.updatedAt ?? base;
				}
			});
			if (!ok) saveOpen = result.type === 'failure' && !!(result.data as FormShape)?.noteProblem;
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Built-in copy',
		save: 'Saved',
		publish: 'Went live',
		restore: 'Brought back an older version',
		archive: 'Went back to the built-in',
		unarchive: 'Brought back'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title={data.list.title}
	back={{ href: '/admin/content/brand/logos', label: 'Brand kit' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => ask(false),
		onPublish: publish,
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
		visibility="Everyone who makes graphics sees the published list ({def.where}). Saving a draft changes nothing for them until you publish."
		label="About this list"
	>
		{#if refusal}<Notice bad>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<FormLayout wide>
				<ListEditor
					bind:items
					fields={data.list.fields}
					itemLabel={(i) => String(i.name ?? i.title ?? '')}
					{newItem}
					problems={f?.problems}
					name="items"
					addLabel="Add an item"
					uid="bk"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="bk-note"
				kind="brand"
				submitLabel={publishing ? 'Publish' : 'Save draft'}
			/>
		</form>

		<!-- Saved changes waiting: this list's publish action saves and publishes what it is sent,
		     and the screen holds exactly what was saved, so it sends that with a plain note. -->
		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden>
			<Hidden
				fields={{
					items: JSON.stringify(items),
					note: 'Published the saved draft',
					baseUpdatedAt: base
				}}
			/>
		</form>
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit} hidden></form>
		<form id="unarchive-form" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>

		<!-- Lists with a File field: the shelf of uploaded files. It reloads only itself, never the list above. -->
		{#if data.shelf}
			<BrandFilesView files={data.shelf.files} archived={data.shelf.archived} />
		{/if}

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
