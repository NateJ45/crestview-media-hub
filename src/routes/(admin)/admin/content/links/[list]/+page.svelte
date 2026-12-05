<script lang="ts">
	// One list of training links, edited with the shared ListEditor inside EditorFrame, with a
	// real preview of how readers see it. Save draft keeps a draft (readers still see the
	// published list); Publish makes it live. The code list is the starting point until someone
	// saves, and the fallback if a saved list is ever invalid, so no screen goes empty. Earlier
	// versions come back from the history; "Use the built-in list" archives, never deletes.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { FormLayout, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import ListEditor from '#lib/components/content/ListEditor.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import LinksPreview from '#lib/components/content/previews/LinksPreview.svelte';
	import PreviewShell from '#lib/components/content/previews/PreviewShell.svelte';
	import { focusPreview } from '#lib/components/content/previews/preview-focus.js';
	import { afterAction, savedLine } from '#lib/editor/after-action.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { linkList, type LinkItem } from '#lib/training-links.js';
	import { fmtAgo } from '../../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		problems?: Record<string, Record<string, string>>;
		updatedAt?: string;
		restored?: boolean;
		items?: LinkItem[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const def = $derived(linkList(data.list.key)!);
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	let items = $state<LinkItem[]>(
		untrack(
			() => ((form as FormShape)?.items as LinkItem[] | undefined) ?? (data.items as LinkItem[])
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

	// What readers see when it is not the draft: the live list, else the built-in one.
	const other = $derived(
		archived || !data.live
			? { label: 'Built-in', items: data.builtIn as LinkItem[] }
			: { label: 'Live', items: data.live as LinkItem[] }
	);
	const differs = $derived(JSON.stringify(items) !== JSON.stringify(other.items));
	const shown = $derived(view === 'other' && differs ? other.items : items);

	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(!archived && data.doc
			? [{ label: 'Use the built-in list', onselect: () => submitById('archive-form') }]
			: [])
	]);

	const newItem = (): LinkItem => ({
		id: globalThis.crypto.randomUUID(),
		...Object.fromEntries(
			data.list.fields.map((fl) => [fl.key, fl.type === 'checkbox' ? false : ''])
		)
	});

	// The closed row says where the link goes: the site's name, never the whole address.
	function siteOf(it: LinkItem): string {
		try {
			return new URL(String(it.href ?? '')).hostname.replace(/^www\./, '');
		} catch {
			return '';
		}
	}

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
					if (!plainSave) items = JSON.parse(JSON.stringify(data.items)) as LinkItem[];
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
	title={data.list.title}
	back={{ href: '/admin/content/links', label: 'Training links' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => ask(false),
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
		visibility="Everyone who uses the hub sees the published list ({def.where}). Saving a draft changes nothing for them until you publish."
		label="About this list"
		previewWide
	>
		{#snippet preview()}
			<PreviewShell compare={differs ? other.label : undefined} bind:view>
				<LinksPreview listKey={data.list.key} items={shown} />
			</PreviewShell>
		{/snippet}

		{#if refusal}<Notice bad={!!refusal.problems || refusal.stale || refusal.noteProblem}>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<FormLayout
				wide
				lede="{data.list.hint} Each link opens the other site's own page: nothing is copied here."
			>
				<ListEditor
					bind:items
					fields={data.list.fields}
					itemLabel={def.itemLabel}
					itemMeta={siteOf}
					{newItem}
					problems={f?.problems}
					name="items"
					addLabel="Add a link"
					uid="tl"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="tl-note"
				kind="links"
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

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
