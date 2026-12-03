<script lang="ts">
	// The daily verses, edited with the shared ListEditor inside EditorFrame, with a live preview of
	// the greeting. Save draft keeps a draft (readers still see the published verses); Publish makes
	// it live. The code list is the starting point until someone saves, and the fallback if a saved
	// list is ever invalid, so the home always has a verse. Earlier versions come back from the
	// history; "Use the built-in verses" archives, never deletes.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, FormLayout, Hidden } from '#lib/components/ui/index.js';
	import VersePreview from '#lib/components/content/previews/VersePreview.svelte';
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
	import {
		NIV_CREDIT,
		VERSE_FIELDS,
		VERSE_LIMITS,
		toVerses,
		type VerseItem,
		type VerseSettings
	} from '#lib/daily-verse.js';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		settingsProblem?: { field: 'version' | 'credit'; message: string };
		problems?: Record<string, Record<string, string>>;
		updatedAt?: string;
		restored?: boolean;
		items?: VerseItem[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	// A success is confirmed by a toast; only a refusal (no `updatedAt`) shows in the page.
	const refusal = $derived(f?.message && !f.updatedAt ? f : null);

	let items = $state<VerseItem[]>(
		untrack(
			() => ((form as FormShape)?.items as VerseItem[] | undefined) ?? (data.items as VerseItem[])
		)
	);
	// The translation and its credit line are one setting for the whole list.
	let version = $state(untrack(() => data.settings.version));
	let credit = $state(untrack(() => data.settings.credit));
	const snapshot = (it: unknown, st: VerseSettings) =>
		JSON.stringify({ items: it, version: st.version, credit: st.credit });
	let saved = $state(untrack(() => snapshot(data.items, data.settings)));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let publishing = $state(false);
	let submitting = $state(false);
	let view = $state<'draft' | 'other'>('draft');

	const archived = $derived(data.doc?.status === 'archived');
	const dirty = $derived(snapshot(items, { version, credit }) !== saved);
	const guard = useUnsavedGuard(() => dirty);

	const doc = $derived(docState({ doc: data.doc, dirty }));
	const actions = $derived(barActions(doc.key, { hasPreview: true }));
	const savedText = $derived(
		data.doc ? savedLine(fmtAgo(data.doc.updatedAt), data.doc.updatedBy) : ''
	);

	// What readers see when it is not the draft: the live verses, else the built-in ones.
	const other = $derived(
		archived || !data.live
			? {
					label: 'Built-in',
					items: data.builtIn as VerseItem[],
					settings: data.builtInSettings
				}
			: {
					label: 'Live',
					items: data.live as VerseItem[],
					settings: data.liveSettings ?? data.builtInSettings
				}
	);
	const differs = $derived(
		snapshot(items, { version, credit }) !== snapshot(other.items, other.settings)
	);
	const shown = $derived(
		view === 'other' && differs
			? toVerses(other.items, other.settings)
			: toVerses(items, { version, credit })
	);
	const fillNiv = () => {
		version = 'NIV';
		credit = NIV_CREDIT;
	};

	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
		...(!archived && data.doc
			? [{ label: 'Use the built-in verses', onselect: () => submitById('archive-form') }]
			: [])
	]);

	const newItem = (): VerseItem => ({
		id: globalThis.crypto.randomUUID(),
		...Object.fromEntries(VERSE_FIELDS.map((fl) => [fl.key, '']))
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
					if (!plainSave) {
						items = JSON.parse(JSON.stringify(data.items)) as VerseItem[];
						version = data.settings.version;
						credit = data.settings.credit;
					}
					saved = plainSave
						? snapshot(items, { version, credit })
						: snapshot(data.items, data.settings);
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
	title="Daily verse"
	back={{ href: '/admin/content', label: 'All content' }}
	bar={{
		state: doc,
		actions,
		saved: savedText,
		onSaveDraft: () => ask(false),
		onPublish: publish,
		preview: { onclick: () => focusPreview() },
		archived: archived
			? { label: 'Bring my verses back', onclick: () => submitById('unarchive-form') }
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
		visibility="Everyone with a My Sundays home sees one published verse a day beside the greeting, in this order, the same verse for everyone. Saving a draft changes nothing for them until you publish."
		label="About the daily verse"
		previewWide
	>
		{#snippet preview()}
			<PreviewShell compare={differs ? other.label : undefined} bind:view>
				<VersePreview verses={shown} />
			</PreviewShell>
		{/snippet}

		{#if refusal}<Notice
				bad={!!refusal.problems ||
					!!refusal.settingsProblem ||
					refusal.stale ||
					refusal.noteProblem}
			>
				{refusal.message}
			</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<FormLayout
				wide
				lede="Short verses about serving, work, gifts and effort. The built-in ones are the Berean Standard Bible, which is free to use. To use the NIV, fill in its credit line, then paste the NIV wording into each verse (up to 500 verses are allowed with the credit)."
			>
				<Field
					label="Translation"
					id="dv-version"
					name="version"
					hint={'Shown after every reference, for example "NIV". Every verse below must be in it.'}
					bind:value={version}
					max={VERSE_LIMITS.version}
					error={f?.settingsProblem?.field === 'version' ? f.settingsProblem.message : undefined}
				/>
				<Field
					label="Credit line"
					id="dv-credit"
					name="credit"
					type="textarea"
					rows={3}
					optional
					hint="The publisher's notice, shown small under the verse. The NIV needs one; the BSB does not."
					bind:value={credit}
					max={VERSE_LIMITS.credit}
					error={f?.settingsProblem?.field === 'credit' ? f.settingsProblem.message : undefined}
				/>
				<div>
					<Button variant="secondary" size="sm" type="button" onclick={fillNiv}>
						Fill in the NIV credit line
					</Button>
				</div>
				<ListEditor
					bind:items
					fields={VERSE_FIELDS}
					itemLabel={(i) => String(i.ref || 'New verse')}
					{newItem}
					problems={f?.problems}
					name="items"
					addLabel="Add a verse"
					uid="dv"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="dv-note"
				kind="verses"
				submitLabel={publishing ? 'Publish' : 'Save draft'}
			/>
		</form>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden>
			<Hidden
				fields={{
					items: JSON.stringify(items),
					version,
					credit,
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
