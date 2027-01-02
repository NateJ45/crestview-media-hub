<script lang="ts">
	// The privacy page: a heading and the words, in the shared editor frame with a preview drawn
	// by the same component as /privacy. The built-in words are a starting draft only: visitors
	// see nothing until an admin publishes. "Take the page down" (in More) archives the document,
	// never deletes it. Earlier versions can be brought back from the history.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { reloadPage } from '#lib/reload.js';
	import { Field, FormLayout, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import PreviewShell from '#lib/components/content/previews/PreviewShell.svelte';
	import { focusPreview } from '#lib/components/content/previews/preview-focus.js';
	import PrivacyArticle from '#lib/components/site/PrivacyArticle.svelte';
	import { afterAction, savedLine } from '#lib/editor/after-action.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import BlockEditor from '#lib/editor/BlockEditor.svelte';
	import type { BlockId } from '#lib/editor/registry.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import type { PrivacyWords } from '#lib/privacy.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		problems?: { field: string; message: string }[];
		updatedAt?: string;
		restored?: boolean;
		values?: PrivacyWords & { note: string };
	} | null;

	// The page draws only headings, paragraphs and lists, so the editor offers only those.
	const PRIVACY_BLOCKS: BlockId[] = ['heading', 'bullets', 'undo', 'redo'];

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const problem = (field: string) => f?.problems?.find((p) => p.field === field)?.message ?? null;
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	const start = untrack(() => (form as FormShape)?.values);
	let saved = $state<PrivacyWords>(untrack(() => ({ ...data.words })));
	let title = $state(start?.title ?? untrack(() => data.words.title));
	let body = $state(start?.body ?? untrack(() => data.words.body));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);
	let view = $state<'draft' | 'other'>('draft');

	const archived = $derived(data.doc?.status === 'archived');
	const dirty = $derived(title !== saved.title || body !== saved.body);
	const guard = useUnsavedGuard(() => dirty);

	// Unlike other built-in words, these are never shown to visitors: say so in the badge.
	const NOT_PUBLIC = 'Not public. Visitors get a "not found" page until an admin publishes this.';
	const doc = $derived.by(() => {
		const s = docState({ doc: data.doc, dirty, hasBuiltIn: false });
		if (s.key === 'builtin') return { ...s, label: 'Not public yet', sentence: NOT_PUBLIC };
		if (s.key === 'draft' || s.key === 'archived') return { ...s, sentence: NOT_PUBLIC };
		return s;
	});
	// The built-in words are a draft nobody has published, not live words: they can be saved or
	// published as they are (through the sheet, which asks for a note), with no edit first.
	const actions = $derived(
		barActions(doc.key === 'builtin' ? 'unsaved' : doc.key, {
			canPublish: data.canPublish,
			hasPreview: true
		})
	);
	const savedText = $derived(
		data.doc ? savedLine(fmtAgo(data.doc.updatedAt), data.doc.updatedBy) : ''
	);

	// What to compare the draft with: the public words if there are any, else the built-in ones.
	const other = $derived(
		data.live ? { label: 'Live', words: data.live } : { label: 'Built-in', words: data.builtIn }
	);
	const differs = $derived(title !== other.words.title || body !== other.words.body);
	const shown = $derived(view === 'other' && differs ? other.words : { title, body });

	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	// The hub's own words move on as it starts keeping something new; the saved ones do not. This
	// brings them into the editor to read, compare and publish. Nothing is saved by it.
	const suggested = $derived(title !== data.builtIn.title || body !== data.builtIn.body);
	function useSuggested() {
		title = data.builtIn.title;
		body = data.builtIn.body;
		view = 'draft';
		toast.show({ message: 'The suggested words are in the editor, not saved yet.', tone: 'info' });
	}
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(suggested && !archived
			? [{ label: 'Use the suggested words', onselect: useSuggested }]
			: []),
		...(data.canPublish && !archived && data.live
			? [{ label: 'Take the page down', onselect: () => submitById('archive-form') }]
			: [])
	]);

	function openSave(live: boolean) {
		goLive = live;
		saveOpen = true;
	}
	// Unsaved words, or the built-in words never saved, go through the sheet (it asks what changed
	// and saves before publishing); saved changes publish at once.
	const publish = () => (dirty || !data.doc ? openSave(true) : submitById('pub-form'));

	const submit: SubmitFunction = ({ action, cancel }) => {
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
					if (!plainSave) {
						title = data.words.title;
						body = data.words.body;
					}
					saved = { title, body };
					base = (d.updatedAt as string | undefined) ?? data.doc?.updatedAt ?? base;
					view = 'draft';
				}
			});
			if (!ok) saveOpen = result.type === 'failure' && !!problem('note');
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Built-in copy',
		save: 'Saved',
		publish: 'Published',
		restore: 'Brought back an older version',
		archive: 'Taken down',
		unarchive: 'Brought back'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="Privacy page"
	back={{ href: '/admin/content', label: 'Website and words' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => openSave(false),
		onPublish: publish,
		preview: { onclick: () => focusPreview() },
		archived:
			archived && data.canPublish
				? { label: 'Bring the page back', onclick: () => submitById('unarchive-form') }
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
		visibility={data.live
			? 'Everyone can read the published words at /privacy, linked from the footer and the sign-in page. A draft is seen only here.'
			: 'Nobody outside the hub sees this yet: /privacy is a "not found" page and no link points to it. Only an admin can publish it, once the church has said yes.'}
		label="About this page"
		previewWide
	>
		{#snippet preview()}
			<PreviewShell compare={differs ? other.label : undefined} bind:view>
				<PrivacyArticle inset title={shown.title} body={shown.body} />
			</PreviewShell>
		{/snippet}

		{#if refusal}<Notice bad>
				{refusal.message}
			</Notice>{/if}
		{#if !data.canPublish}
			<Notice>You can write and save a draft. An admin publishes it.</Notice>
		{/if}

		<form method="POST" action="?/save" use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base, publish: goLive ? '1' : '0' }} />

			<FormLayout wide lede="Type {'{coordinators}'} where the leaders' names should go.">
				<Field
					label="Heading"
					id="privacy-title"
					name="title"
					bind:value={title}
					error={problem('title')}
					max={data.limits.title}
				/>
				<Field
					label="The words"
					id="privacy-body"
					value={body}
					error={problem('body')}
					max={data.limits.body}
				>
					{#snippet children()}
						<BlockEditor
							bind:value={body}
							blocks={PRIVACY_BLOCKS}
							label="The words"
							placeholder="Start writing. A line starting ## is a heading, - starts a list."
							hint="Select a line, then press Heading or List. Bold and links are not used on this page."
							previewTitle={title}
						/>
					{/snippet}
				</Field>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={problem('note')}
				id="privacy-note"
				submitLabel={goLive ? 'Publish' : 'Save the draft'}
			/>
		</form>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit} hidden></form>
		<form id="unarchive-form" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
