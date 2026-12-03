<script lang="ts">
	// Church staff, edited with the shared ListEditor inside EditorFrame, with a live preview of
	// the section the team directory shows. Save draft keeps a draft (the directory still shows
	// the published list); Publish makes it live. The list starts empty and the directory hides
	// the section until something is published. Earlier versions come back from the history;
	// "Hide the list" archives, never deletes. Real names are typed here, never committed.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { FormLayout, Hidden } from '#lib/components/ui/index.js';
	import StaffList from '#lib/components/profile/StaffList.svelte';
	import StaffPhotos from '#lib/components/profile/StaffPhotos.svelte';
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
	import { STAFF_FIELDS, toStaff, type StaffItem } from '#lib/church-staff.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		problems?: Record<string, Record<string, string>>;
		updatedAt?: string;
		restored?: boolean;
		items?: StaffItem[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	let items = $state<StaffItem[]>(
		untrack(
			() => ((form as FormShape)?.items as StaffItem[] | undefined) ?? (data.items as StaffItem[])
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

	// What readers see when it is not the draft: the live list, else nothing (empty).
	const other = $derived(
		archived || !data.live
			? { label: 'Built-in', items: data.builtIn as StaffItem[] }
			: { label: 'Live', items: data.live as StaffItem[] }
	);
	const differs = $derived(JSON.stringify(items) !== JSON.stringify(other.items));
	const shown = $derived(toStaff(view === 'other' && differs ? other.items : items));

	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(!archived && data.doc
			? [{ label: 'Hide the list', onselect: () => submitById('archive-form') }]
			: [])
	]);

	const newItem = (): StaffItem => ({
		id: globalThis.crypto.randomUUID(),
		...Object.fromEntries(STAFF_FIELDS.map((fl) => [fl.key, '']))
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
					if (!plainSave) items = JSON.parse(JSON.stringify(data.items)) as StaffItem[];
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
		archive: 'Hidden',
		unarchive: 'Brought back'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="Church staff"
	back={{ href: '/admin/content', label: 'All content' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => ask(false),
		onPublish: publish,
		preview: { onclick: () => focusPreview() },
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
		visibility="Signed-in team members see the published list under the team in the team directory. It is never on a public page, and the worship team and church staff do not see it. Saving a draft changes nothing until you publish."
		label="About the staff list"
		previewWide
	>
		{#snippet preview()}
			<PreviewShell compare={differs ? other.label : undefined} bind:view>
				<StaffList staff={shown} preview />
			</PreviewShell>
		{/snippet}

		{#if refusal}<Notice bad={!!refusal.problems || refusal.stale || refusal.noteProblem}>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<FormLayout
				wide
				lede="The church's staff, as the church lists them: a name, a job title and their work email. Only add an email the church has published."
			>
				<ListEditor
					bind:items
					fields={STAFF_FIELDS}
					itemLabel={(i) => String(i.name || 'New person')}
					{newItem}
					problems={f?.problems}
					name="items"
					addLabel="Add a person"
					uid="st"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="st-note"
				kind="staff"
				submitLabel={publishing ? 'Publish' : 'Save draft'}
			/>
		</form>

		<StaffPhotos bind:items />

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
