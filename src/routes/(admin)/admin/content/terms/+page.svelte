<script lang="ts">
	// The glossary, edited with the shared ListEditor inside EditorFrame, with a live preview of
	// the cards readers open. Save draft keeps a draft (readers still see the published terms);
	// Publish makes it live. The code list is the starting point until someone saves, and the
	// fallback if a saved list is ever invalid, so the hub never loses its terms. Earlier
	// versions come back from the history; "Use the built-in terms" archives, never deletes.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { FormLayout, Hidden } from '#lib/components/ui/index.js';
	import GlossaryPreview from '#lib/components/content/previews/GlossaryPreview.svelte';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import ListEditor from '#lib/components/content/ListEditor.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import PreviewShell from '#lib/components/content/previews/PreviewShell.svelte';
	import { focusPreview } from '#lib/components/content/previews/preview-focus.js';
	import { afterAction, savedLine } from '#lib/editor/after-action.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { TERM_FIELDS, toTerms, type TermItem } from '#lib/glossary.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		problems?: Record<string, Record<string, string>>;
		updatedAt?: string;
		restored?: boolean;
		items?: TermItem[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	let items = $state<TermItem[]>(
		untrack(
			() => ((form as FormShape)?.items as TermItem[] | undefined) ?? (data.items as TermItem[])
		)
	);
	let saved = $state(untrack(() => JSON.stringify(data.items)));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let publishing = $state(false);
	let submitting = $state(false);
	let view = $state<'draft' | 'other'>('draft');

	const archived = $derived(data.doc?.status === 'archived');
	const dirty = $derived(JSON.stringify(items) !== saved);
	const guard = useUnsavedGuard(() => dirty);

	const doc = $derived(docState({ doc: data.doc, dirty }));
	const actions = $derived(barActions(doc.key, { hasPreview: true }));
	const savedText = $derived(
		data.doc ? savedLine(fmtAgo(data.doc.updatedAt), data.doc.updatedBy) : ''
	);

	// What readers see when it is not the draft: the live terms, else the built-in ones.
	const other = $derived(
		archived || !data.live
			? { label: 'Built-in', items: data.builtIn as TermItem[] }
			: { label: 'Live', items: data.live as TermItem[] }
	);
	const differs = $derived(JSON.stringify(items) !== JSON.stringify(other.items));
	const shown = $derived(toTerms(view === 'other' && differs ? other.items : items));

	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(!archived && data.doc
			? [{ label: 'Use the built-in terms', onselect: () => submitById('archive-form') }]
			: [])
	]);

	const newItem = (): TermItem => ({
		id: globalThis.crypto.randomUUID(),
		...Object.fromEntries(TERM_FIELDS.map((fl) => [fl.key, '']))
	});

	function ask(publish: boolean) {
		publishing = publish;
		saveOpen = true;
	}
	const publish = () => (dirty ? ask(true) : submitById('pub-form'));

	const submit: SubmitFunction = ({ action, cancel }) => {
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
					if (!plainSave) items = JSON.parse(JSON.stringify(data.items)) as TermItem[];
					saved = JSON.stringify(plainSave ? items : data.items);
					base = (d.updatedAt as string | undefined) ?? data.doc?.updatedAt ?? base;
					view = 'draft';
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
	title="Glossary terms"
	back={{ href: '/admin/content', label: 'All content' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => ask(false),
		onPublish: publish,
		preview: { onclick: () => focusPreview() },
		archived: archived
			? { label: 'Bring my terms back', onclick: () => submitById('unarchive-form') }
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
		visibility="Everyone signed in to the hub sees the published terms: the first time a word appears in a guide, lesson, checklist step, news item or help card it gets a dotted underline, and a tap shows what it means. Saving a draft changes nothing for them until you publish."
		label="About the glossary"
		previewWide
	>
		{#snippet preview()}
			<PreviewShell compare={differs ? other.label : undefined} bind:view>
				<GlossaryPreview terms={shown} />
			</PreviewShell>
		{/snippet}

		{#if refusal}<Notice bad={!!refusal.problems || refusal.stale || refusal.noteProblem}>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<FormLayout
				wide
				lede="Words volunteers might not know yet. Keep the meaning to one short sentence; anything longer goes under More about it. Only the first use on a page is underlined, never headings or links."
			>
				<ListEditor
					bind:items
					fields={TERM_FIELDS}
					itemLabel={(i) => String(i.term || 'New term')}
					{newItem}
					problems={f?.problems}
					name="items"
					addLabel="Add a term"
					uid="gl"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="gl-note"
				kind="glossary"
				submitLabel={publishing ? 'Publish' : 'Save draft'}
			/>
		</form>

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

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
