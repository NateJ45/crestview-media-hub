<script lang="ts">
	// One checklist in the shared block editor on the editor template. The steps are the
	// numbered list ("Steps" on the toolbar); anything written inside a step (why, a picture,
	// an "If this goes wrong" box with a guide link) shows under that step on the volunteer's
	// checklist. Publish makes it what volunteers see; "Save as a draft" (in More) keeps a
	// draft. Earlier versions can be brought back from the history.
	import { serviceName, jobName } from '#lib/catalog.js';
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Field, FormLayout } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import BlockEditor from '#lib/editor/BlockEditor.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { uploadWikiPicture } from '#lib/wiki/upload.js';
	import { WIKI_LIMITS } from '#lib/wiki/types.js';
	import { CHECKLIST_BLOCKS, parseChecklist, stepsToMarkdown } from '#lib/checklists.js';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import { fmtAgo, lastSaved } from '../../format.js';
	import type { PageProps } from './$types';
	import { page } from '$app/state';
	import { backLink } from '#lib/back-link.js';

	type FormShape = {
		message?: string;
		field?: string;
		stale?: boolean;
		updatedAt?: string;
		restored?: boolean;
		values?: { body: string; minutes: string; guide: string; note: string };
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const name = $derived(`${serviceName(data.slot.service)} ${jobName(data.slot.role)}`);

	const fromData = () => ({
		body: data.doc?.body ?? stepsToMarkdown(['']),
		minutes: data.doc?.minutes ? String(data.doc.minutes) : '',
		guide: data.doc?.guide ?? ''
	});
	let saved = $state(untrack(fromData));
	const start = untrack(() => (form as FormShape)?.values ?? { ...fromData(), note: '' });
	let body = $state(start.body);
	let minutes = $state(start.minutes);
	let guide = $state(start.guide);
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let tab = $state<'write' | 'preview'>('write');
	let mode = $state<'rich' | 'markdown'>('rich');
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);

	const dirty = $derived(body !== saved.body || minutes !== saved.minutes || guide !== saved.guide);
	const guard = useUnsavedGuard(() => dirty);
	const parsed = $derived(parseChecklist(body));
	const links = $derived(
		data.guides.map((g) => ({ id: g.id, title: g.title, href: `/wiki/${g.slug}` }))
	);

	const dstate = $derived(
		docState({
			doc: data.doc ? { status: data.doc.status, hasChanges: data.doc.hasChanges } : null,
			dirty,
			hasBuiltIn: false
		})
	);
	const acts = $derived(barActions(dstate.key, { canPublish: true, hasPreview: true }));
	const sendForm = (id: string) => (document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived(data.revisions.length ? [{ label: 'History', href: '#history' }] : []);

	function openSave(live: boolean) {
		goLive = live;
		saveOpen = true;
	}

	const submit: SubmitFunction = ({ action, cancel }) => {
		// Archive and restore would drop or replace the typed words: wait until they are saved or undone.
		if (dirty && (action.search.startsWith('?/archive') || action.search.startsWith('?/restore'))) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as
					{ updatedAt?: string; restored?: boolean; message?: string } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				toast.show({ message: d?.message ?? 'Done.', tone: 'ok' });
				// A restore replaces the text; a save keeps what is on screen.
				if (d?.restored) {
					body = data.doc?.body ?? body;
					minutes = data.doc?.minutes ? String(data.doc.minutes) : '';
					guide = data.doc?.guide ?? '';
				}
				saved = { body, minutes, guide };
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
			}
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Started',
		save: 'Saved',
		publish: 'Published',
		restore: 'Brought back an older version',
		archive: 'Archived',
		unarchive: 'Brought back'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="{name} checklist"
	back={backLink(
		page.url,
		{ href: '/admin/wiki?kind=checklists', label: 'All checklists' },
		'Back to the checklist'
	)}
	bar={{
		state: dstate,
		actions: acts,
		saved: data.doc && !dirty ? lastSaved(data.doc.updatedAt) : '',
		onSaveDraft: () => openSave(false),
		onPublish: () => (dirty ? openSave(true) : sendForm('pub-form')),
		preview: { onclick: () => (tab = 'preview') },
		menu,
		busy: submitting
	}}
>
	<EditorFrame
		state={dstate}
		saved={data.doc ? lastSaved(data.doc.updatedAt) : ''}
		by={data.doc?.updatedBy ?? ''}
		published={data.doc?.published
			? { by: data.doc.published.by, when: fmtAgo(data.doc.published.at) }
			: null}
		visibility="Volunteers doing {name} see it as their checklist once it is published. A draft is seen only here."
		label="About this checklist"
	>
		{#if f?.message && !f.updatedAt}<Notice bad>{f.message}</Notice>{/if}

		<form method="POST" action="?/save" use:enhance={submit}>
			<input type="hidden" name="baseUpdatedAt" value={base} />
			<input type="hidden" name="body" value={body} />
			<input type="hidden" name="publish" value={goLive ? '1' : '0'} />

			<FormLayout
				wide
				lede="The numbered steps are what volunteers tick. Write anything extra inside a step: why it matters, a picture, or what to do if it goes wrong."
			>
				<div class="form-row">
					<Field
						label="Minutes to arrive before the service"
						optional
						id="ck-minutes"
						name="minutes"
						inputmode="numeric"
						bind:value={minutes}
						error={f?.field === 'minutes' ? f.message : null}
					/>
					<Field
						type="select"
						label="Guide it goes with"
						optional
						id="ck-guide"
						name="guide"
						bind:value={guide}
						options={[
							{ value: '', label: 'No guide' },
							...data.guides.map((g) => ({ value: g.slug, label: g.title }))
						]}
						error={f?.field === 'guide' ? f.message : null}
					/>
				</div>

				<p class="adm-meta" aria-live="polite">
					{parsed.steps.length} step{parsed.steps.length === 1 ? '' : 's'}{parsed.steps.some(
						(s) => !s.text
					)
						? '. A step with no words of its own cannot be ticked: start each step with a sentence.'
						: ''}
				</p>

				<BlockEditor
					bind:value={body}
					bind:tab
					bind:mode
					blocks={CHECKLIST_BLOCKS}
					{links}
					upload={uploadWikiPicture}
					maxImageBytes={WIKI_LIMITS.assetBytes}
					previewTitle="{name} checklist"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.field === 'note' ? f.message : null}
				id="ck-note"
				kind="checklist"
				submitLabel={goLive ? 'Publish' : 'Save the draft'}
			/>
		</form>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
