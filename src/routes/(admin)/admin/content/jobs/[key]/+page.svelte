<script lang="ts">
	// One job's public wording: seven plain fields in two groups (what the card shows, what the
	// job page shows), in the shared editor frame with a real preview from the draft. The bar
	// saves a draft or publishes; "Use the built-in words" (in More) archives the document,
	// never deletes it. Earlier versions can be brought back from the history.
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { backLink } from '#lib/back-link.js';
	import { focusWordsSoon } from '#lib/editor/find-words.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { reloadPage } from '#lib/reload.js';
	import { Field, FieldGroup, FormLayout, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import JobPreview from '#lib/components/content/previews/JobPreview.svelte';
	import PreviewShell from '#lib/components/content/previews/PreviewShell.svelte';
	import { focusPreview } from '#lib/components/content/previews/preview-focus.js';
	import { afterAction, savedLine } from '#lib/editor/after-action.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { JOB_GROUPS, type JobWording } from '#lib/job-wording.js';
	import { fmtAgo } from '../../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		problems?: { field: string; message: string }[];
		updatedAt?: string;
		restored?: boolean;
		values?: JobWording & { note: string };
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const problem = (field: string) => f?.problems?.find((p) => p.field === field)?.message ?? null;
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	let saved = $state<JobWording>(untrack(() => ({ ...data.wording })));
	let words = $state<JobWording>(
		untrack(() => ({ ...((form as FormShape)?.values ?? data.wording) }))
	);
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);
	let view = $state<'draft' | 'other'>('draft');

	// "Edit these words" on the live page opens here on the field that holds them.
	onMount(() => focusWordsSoon(page.url.searchParams.get('words')));

	const archived = $derived(data.doc?.status === 'archived');
	const dirty = $derived(data.fields.some((i) => words[i.key] !== saved[i.key]));
	const guard = useUnsavedGuard(() => dirty);

	const doc = $derived(docState({ doc: data.doc, dirty }));
	const actions = $derived(barActions(doc.key, { hasPreview: true }));
	const savedText = $derived(
		data.doc ? savedLine(fmtAgo(data.doc.updatedAt), data.doc.updatedBy) : ''
	);

	// What readers see when it is not the draft: the live words, else the built-in ones.
	const other = $derived(
		archived || !data.live
			? { label: 'Built-in', words: data.builtIn }
			: { label: 'Live', words: data.live }
	);
	const differs = $derived(data.fields.some((i) => words[i.key] !== other.words[i.key]));
	const shown = $derived(view === 'other' && differs ? other.words : words);

	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(!archived && data.doc
			? [{ label: 'Use the built-in words', onselect: () => submitById('archive-form') }]
			: [])
	]);

	function openSave(live: boolean) {
		goLive = live;
		saveOpen = true;
	}
	// Unsaved words go through the sheet (it asks what changed); saved changes publish at once.
	const publish = () => (dirty ? openSave(true) : submitById('pub-form'));

	const submit: SubmitFunction = ({ action, cancel }) => {
		// Archive and restore would drop or replace the typed words: wait until they are saved or undone.
		if (dirty && (action.search.startsWith('?/archive') || action.search.startsWith('?/restore'))) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		const plainSave = action.search === '?/save' && !goLive;
		return async ({ result, update }) => {
			submitting = false;
			const ok = await afterAction({
				result,
				update,
				refresh: () => reloadPage(),
				onSuccess: (d) => {
					saveOpen = false;
					note = '';
					// A plain save keeps what is typed; every other action shows the fresh words.
					if (!plainSave) words = { ...data.wording };
					saved = { ...words };
					base = (d.updatedAt as string | undefined) ?? data.doc?.updatedAt ?? base;
					view = 'draft';
				}
			});
			// A problem with the note keeps the sheet open; a problem beside a field closes it.
			if (!ok) saveOpen = result.type === 'failure' && !!problem('note');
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
	const rowsFor = (max: number) => Math.min(4, Math.max(2, Math.ceil(max / 100)));
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="{data.name} wording"
	back={backLink(
		page.url,
		{ href: '/admin/content?show=jobs', label: 'All jobs' },
		page.url.searchParams.get('from')?.startsWith('/admin/content')
			? 'Back to your search'
			: 'Back to the page'
	)}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => openSave(false),
		onPublish: publish,
		preview: { onclick: () => focusPreview() },
		archived: archived
			? { label: 'Bring my words back', onclick: () => submitById('unarchive-form') }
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
		visibility="Everyone who visits the public site sees the published words on the {data.name} card. A draft is seen only here."
		label="About this wording"
		previewWide
	>
		{#snippet preview()}
			<PreviewShell compare={differs ? other.label : undefined} bind:view>
				<JobPreview jobKey={data.key} words={shown} />
			</PreviewShell>
		{/snippet}

		{#if refusal}<Notice bad>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action="?/save" use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base, publish: goLive ? '1' : '0' }} />

			<FormLayout wide lede="These words win over the same job's words inside a page.">
				{#each JOB_GROUPS as g (g.key)}
					<FieldGroup label={g.label}>
						{#each data.fields.filter((i) => i.group === g.key) as info (info.key)}
							<Field
								type={info.long ? 'textarea' : 'text'}
								rows={info.long ? rowsFor(info.max) : undefined}
								label={info.label}
								id="jw-{info.key}"
								name={info.key}
								bind:value={words[info.key]}
								error={problem(info.key)}
								hint={info.hint}
								max={info.max}
							/>
						{/each}
					</FieldGroup>
				{/each}
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={problem('note')}
				id="jw-note"
				kind="job"
				submitLabel={goLive ? 'Publish' : 'Save the draft'}
			/>
		</form>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit} hidden></form>
		<form id="unarchive-form" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
