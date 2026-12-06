<script lang="ts">
	// Shoot templates, edited with the shared ListEditor inside EditorFrame. Save draft keeps a
	// draft (Post a shoot still offers the published list); Publish makes it live. Until the first
	// publish the built-in templates show. Earlier versions come back from the history; "Use the
	// built-in ones" archives, never deletes. No names, places or dates in a template.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { FormLayout, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import ListEditor from '#lib/components/content/ListEditor.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { afterAction, savedLine } from '#lib/editor/after-action.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { SHOOT_TEMPLATE_FIELDS, type ShootTemplateItem } from '#lib/shoot-templates.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		problems?: Record<string, Record<string, string>>;
		updatedAt?: string;
		restored?: boolean;
		items?: ShootTemplateItem[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	let items = $state<ShootTemplateItem[]>(
		untrack(
			() =>
				((form as FormShape)?.items as ShootTemplateItem[] | undefined) ??
				(data.items as ShootTemplateItem[])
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
			? [{ label: 'Use the built-in ones', onselect: () => submitById('archive-form') }]
			: [])
	]);

	const newItem = (): ShootTemplateItem => ({
		id: globalThis.crypto.randomUUID(),
		name: '',
		kind: 'both',
		brief: ''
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
					if (!plainSave) items = JSON.parse(JSON.stringify(data.items)) as ShootTemplateItem[];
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
		archive: 'Back to the built-in ones',
		unarchive: 'Brought back'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="Shoot templates"
	back={{ href: '/admin/content', label: 'All content' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => ask(false),
		onPublish: publish,
		archived: archived
			? { label: 'Show the list again', onclick: () => submitById('unarchive-form') }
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
		visibility={data.builtIn
			? 'Leaders see the built-in templates in "Start from a template" on Post a shoot until you publish a list here. Saving a draft changes nothing until you publish.'
			: 'Leaders see the published list in "Start from a template" on Post a shoot. Picking one only fills the form; the shoot is not linked to it. Saving a draft changes nothing until you publish.'}
		label="About shoot templates"
	>
		{#if refusal}<Notice bad={!!refusal.problems || refusal.stale || refusal.noteProblem}>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<FormLayout
				wide
				lede="A starting point for a kind of shoot: a name, photo or video, a shot list and the tricky bits. Leave out names, places and dates; the leader adds them when posting."
			>
				<ListEditor
					bind:items
					fields={SHOOT_TEMPLATE_FIELDS}
					itemLabel={(i) => String(i.name || 'New template')}
					{newItem}
					problems={f?.problems}
					name="items"
					addLabel="Add a template"
					uid="stm"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="stm-note"
				kind="shoot-template"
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
