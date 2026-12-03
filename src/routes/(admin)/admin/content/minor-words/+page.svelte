<script lang="ts">
	// The one plain sentence under each under-18 consent switch. Words, not rules: they say what
	// the hub does with each answer and are never the church's policy. Save goes live at once
	// (no draft), with a note, and every save is kept in the history below.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Field, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { CONSENT_SENTENCE_LABELS, type ConsentSentences } from '#lib/minor-words.js';
	import { fmtAgo, lastSaved } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		problems?: { field: string; message: string }[];
		updatedAt?: string;
		restored?: boolean;
		values?: Partial<ConsentSentences> & { note?: string };
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const problem = (field: string) => f?.problems?.find((p) => p.field === field)?.message ?? null;
	const KEYS = ['team', 'website', 'social', 'sharing'] as const;

	const start = untrack(() => (form as FormShape)?.values);
	let saved = $state<ConsentSentences>(untrack(() => ({ ...data.sentences })));
	let vals = $state<ConsentSentences>({
		team: start?.team ?? untrack(() => data.sentences.team),
		website: start?.website ?? untrack(() => data.sentences.website),
		social: start?.social ?? untrack(() => data.sentences.social),
		sharing: start?.sharing ?? untrack(() => data.sentences.sharing)
	});
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let submitting = $state(false);

	const dirty = $derived(KEYS.some((k) => vals[k] !== saved[k]));
	const guard = useUnsavedGuard(() => dirty);

	const dstate = $derived(
		docState({
			doc: data.doc ? { status: 'published', hasChanges: false } : null,
			dirty,
			hasBuiltIn: true
		})
	);
	const acts = $derived({
		...barActions(dstate.key, { canPublish: true, hasPreview: false }),
		saveDraft: { enabled: false, reason: 'These words go live when saved.' }
	});
	const menu = $derived(data.revisions.length ? [{ label: 'History', href: '#history' }] : []);

	const submit: SubmitFunction = ({ action, cancel }) => {
		if (dirty && action.search.startsWith('?/restore')) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as { updatedAt?: string; restored?: boolean } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				toast.show({
					message: d?.restored ? 'Brought back that version.' : 'Saved. The words are live.',
					tone: 'ok'
				});
				if (d?.restored) vals = { ...data.sentences };
				saved = { ...vals };
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
				saveOpen = result.type === 'failure' && !!problem('note');
			}
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Built-in copy',
		save: 'Saved',
		publish: 'Went live',
		restore: 'Brought back an older version'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="Under-18 consent words"
	back={{ href: '/admin/content', label: 'All content' }}
	bar={{
		state: dstate,
		actions: acts,
		saved: data.doc ? lastSaved(data.doc.updatedAt) : '',
		onPublish: () => (saveOpen = true),
		publishLabel: 'Save',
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
		visibility="Leaders and admins who open an under-18 record see these sentences under each consent switch."
		label="About these words"
	>
		{#if f?.message && !f.updatedAt}<Notice bad={!!f.problems?.length || f.stale}>
				{f.message}
			</Notice>{/if}

		<form method="POST" action="?/save" class="stack" style="gap: var(--s-5)" use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<p style="margin: 0; color: var(--ink3); max-width: 72ch">
				These words describe what the hub does with each answer. They are not church policy and
				should not read like it. One plain sentence for each switch.
			</p>
			<div class="stack" style="max-width: 44rem">
				{#each KEYS as k (k)}
					<Field
						type="textarea"
						rows={3}
						label={CONSENT_SENTENCE_LABELS[k]}
						id="mw-{k}"
						name={k}
						bind:value={vals[k]}
						maxlength={data.max}
						error={problem(k)}
						hint="{vals[k].length} of {data.max} characters."
					/>
				{/each}
			</div>
			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={problem('note')}
				id="mw-change"
				submitLabel="Save"
				kind="settings"
			/>
		</form>

		<div id="history">
			<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
		</div>
	</EditorFrame>
</ContentEditor>
