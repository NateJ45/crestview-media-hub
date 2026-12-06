<script lang="ts">
	// Shoot reminders: the heading and words of each step, edited with the shared ListEditor inside
	// EditorFrame. Save draft keeps a draft; Publish makes it live for reminders made from then on
	// (notes already sent keep their words). Until the first publish the built-in words are used.
	// "Use the built-in ones" archives, never deletes. Never a person's name in the words.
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
	import {
		SHOOT_REMINDER_FIELDS,
		STEP_LABELS,
		type ReminderItem,
		type ReminderStep
	} from '#lib/shoot-reminders.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		problems?: Record<string, Record<string, string>>;
		updatedAt?: string;
		restored?: boolean;
		items?: ReminderItem[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	let items = $state<ReminderItem[]>(
		untrack(
			() =>
				((form as FormShape)?.items as ReminderItem[] | undefined) ?? (data.items as ReminderItem[])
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

	// The six steps are fixed; an extra note added here is never sent.
	const newItem = (): ReminderItem => ({
		id: globalThis.crypto.randomUUID(),
		title: '',
		body: ''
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
					if (!plainSave) items = JSON.parse(JSON.stringify(data.items)) as ReminderItem[];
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
	title="Shoot reminders"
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
			? 'People holding a shoot spot get the built-in reminder words until you publish a list here. Saving a draft changes nothing until you publish.'
			: 'People holding a shoot spot get the published words. Reminders already sent keep their words. Saving a draft changes nothing until you publish.'}
		label="About shoot reminders"
	>
		{#if refusal}<Notice bad={!!refusal.problems || refusal.stale || refusal.noteProblem}>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<FormLayout
				wide
				lede="One note for each step of the lead-up to a shoot: a few days out, how to prepare, time to go, back up, pictures due and bringing kit back. The prep tips can change with the season. Tokens fill in from the shoot: {'{title}'} {'{time}'} {'{place}'} {'{arriveBy}'} {'{uploadBy}'}. Never put a person's name in."
			>
				<ListEditor
					bind:items
					fields={SHOOT_REMINDER_FIELDS}
					itemLabel={(i) => STEP_LABELS[i.id as ReminderStep] ?? 'Not a step (never sent)'}
					{newItem}
					problems={f?.problems}
					name="items"
					addLabel="Add a note"
					uid="srm"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="srm-note"
				kind="shoot-reminder"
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
