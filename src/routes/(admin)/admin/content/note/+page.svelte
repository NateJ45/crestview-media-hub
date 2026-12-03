<script lang="ts">
	// The coordinators' note: a heading and a few lines, live the moment you save (no draft). A
	// new save is a new version, so everyone reads it open once, then it folds to one line on
	// their home. "Take the note down" removes it for everyone; the words and history stay.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { fmtAgo, lastSaved } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		problems?: { field: string; message: string }[];
		updatedAt?: string;
		down?: boolean;
		values?: { title: string; body: string; note: string };
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const problem = (field: string) => f?.problems?.find((p) => p.field === field)?.message ?? null;

	const start = untrack(() => (form as FormShape)?.values);
	let saved = $state(untrack(() => ({ ...data.note })));
	let title = $state(start?.title ?? untrack(() => data.note.title));
	let body = $state(start?.body ?? untrack(() => data.note.body));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let submitting = $state(false);

	const dirty = $derived(title !== saved.title || body !== saved.body);
	const guard = useUnsavedGuard(() => dirty);
	const live = $derived(data.doc?.status === 'published');

	const dstate = $derived(
		docState({
			doc: data.doc
				? { status: data.doc.status === 'archived' ? 'archived' : 'published', hasChanges: false }
				: null,
			dirty,
			hasBuiltIn: false
		})
	);
	const acts = $derived({
		...barActions(dirty ? 'unsaved' : dstate.key, { canPublish: true, hasPreview: false }),
		saveDraft: { enabled: false, reason: 'A note goes live when saved.' }
	});

	const submit: SubmitFunction = ({ action, cancel }) => {
		if (dirty && action.search.startsWith('?/takedown')) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as { updatedAt?: string; down?: boolean } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				toast.show({
					message: d?.down ? 'The note is down.' : 'Saved. The note is live.',
					tone: 'ok'
				});
				saved = { title, body };
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
				saveOpen = result.type === 'failure' && !!problem('note');
			}
		};
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="A note from the coordinators"
	back={{ href: '/admin/content', label: 'All content' }}
	bar={{
		state: dstate,
		actions: acts,
		saved: data.doc ? lastSaved(data.doc.updatedAt) : '',
		onPublish: () => (saveOpen = true),
		publishLabel: 'Save',
		menu: [],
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
		visibility="Everyone who is on a team sees it on their home. Saving makes a new version: each person reads it open once, then it folds to one line."
		label="About this note"
	>
		{#if f?.message && !f.updatedAt && !f.down}<Notice bad={!!f.problems?.length || f.stale}>
				{f.message}
			</Notice>{/if}

		<form method="POST" action="?/save" class="stack" style="gap: var(--s-5)" use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<p style="margin: 0; color: var(--ink3); max-width: 72ch">
				One short note, for everyone. Keep it to what people need to know this week. Plain words: no
				links or formatting.
			</p>
			<div class="stack" style="max-width: 44rem">
				<Field
					label="Heading"
					id="note-title"
					name="title"
					bind:value={title}
					maxlength={data.limits.title}
					error={problem('title')}
				/>
				<Field
					type="textarea"
					rows={6}
					label="The note"
					id="note-body"
					name="body"
					bind:value={body}
					maxlength={data.limits.body}
					error={problem('body')}
					hint="{body.length} of {data.limits.body} characters."
				/>
			</div>
			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={problem('note')}
				id="note-change"
				submitLabel="Save"
				kind="settings"
			/>
		</form>

		{#if live}
			<form method="POST" action="?/takedown" use:enhance={submit}>
				<Button type="submit" variant="quiet" busy={submitting}>Take the note down</Button>
				<p class="adm-muted" style="margin: var(--s-2) 0 0">
					Nobody sees it any more. The words and history stay, and a later save puts a note back.
				</p>
			</form>
		{/if}
	</EditorFrame>
</ContentEditor>
