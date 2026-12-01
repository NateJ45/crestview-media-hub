<script lang="ts">
	// One job's public wording: seven plain fields, each with a one-line hint, in the shared
	// editor frame. Publish makes it what the public site says; "Save as a draft" (in More)
	// keeps a draft. Earlier versions can be brought back from the history, and "Use the
	// built-in words" archives the document (never deletes it).
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, FormLayout, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import type { JobWording } from '#lib/job-wording.js';
	import { fmtAgo, lastSaved } from '../../../format.js';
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

	let saved = $state<JobWording>(untrack(() => ({ ...data.wording })));
	let words = $state<JobWording>(
		untrack(() => ({ ...((form as FormShape)?.values ?? data.wording) }))
	);
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);

	const archived = $derived(data.doc?.status === 'archived');
	const dirty = $derived(data.fields.some((i) => words[i.key] !== saved[i.key]));
	const guard = useUnsavedGuard(() => dirty);

	const stateLabel = $derived(
		!data.doc
			? 'Built-in words'
			: archived
				? 'Archived: the built-in words show'
				: data.doc.status === 'draft'
					? 'Draft, not live yet'
					: data.doc.hasChanges
						? 'Unpublished changes'
						: 'Live'
	);
	const clean = $derived(data.doc?.status === 'published' && !dirty && !data.doc.hasChanges);
	const statusLine = $derived(
		`${stateLabel}. ${
			dirty
				? 'You have changes that are not saved.'
				: data.doc
					? `${lastSaved(data.doc.updatedAt)}.`
					: ''
		}`
	);
	const frameState = $derived({
		label: stateLabel,
		tone:
			!data.doc || archived || data.doc.status === 'draft'
				? ('neutral' as const)
				: data.doc.hasChanges
					? ('warn' as const)
					: ('ok' as const)
	});
	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived([
		...(!archived && !clean ? [{ label: 'Save as a draft', onselect: () => openSave(false) }] : []),
		...(!archived && data.doc?.hasChanges && !dirty
			? [{ label: 'Publish the saved draft', onselect: () => submitById('pub-form') }]
			: []),
		...(!archived && data.doc
			? [{ label: 'Use the built-in words', onselect: () => submitById('archive-form') }]
			: []),
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : [])
	]);

	function openSave(live: boolean) {
		goLive = live;
		saveOpen = true;
	}

	const submit: SubmitFunction = () => {
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as { updatedAt?: string; restored?: boolean } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				// A restore replaces the words; a save keeps what is on screen.
				if (d?.restored) words = { ...data.wording };
				saved = { ...words };
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
				// A problem with the note keeps the sheet open; a problem beside a field closes it.
				saveOpen = result.type === 'failure' && !!problem('note');
			}
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Started',
		save: 'Saved',
		publish: 'Published',
		restore: 'Brought back an older version',
		archive: 'Went back to the built-in words',
		unarchive: 'Brought the words back'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

{#snippet primary()}
	{#if archived}
		<Button type="button" onclick={() => submitById('unarchive-form')} disabled={submitting}>
			Bring my words back
		</Button>
	{:else if !clean}
		<Button type="button" onclick={() => openSave(true)} disabled={submitting}>Publish</Button>
	{/if}
{/snippet}

<ContentEditor
	title="{data.name} wording"
	back={{ href: '/admin/content/jobs', label: 'All jobs' }}
	status={statusLine}
	{primary}
	{menu}
>
	<EditorFrame
		state={frameState}
		saved={data.doc ? lastSaved(data.doc.updatedAt) : ''}
		by={data.doc?.updatedBy ?? ''}
		published={data.doc?.published
			? { by: data.doc.published.by, when: fmtAgo(data.doc.published.at) }
			: null}
		visibility="Everyone who visits the public site sees the published words on the {data.name} card. A draft is seen only here."
		label="About this wording"
	>
		{#if f?.message}<Notice bad={!!f.problems?.length || f.stale}>{f.message}</Notice>{/if}

		<form method="POST" action="?/save" use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base, publish: goLive ? '1' : '0' }} />

			<FormLayout
				wide
				lede="Plain words only. The name, colour, icon and picture of the job stay as they are. These words win over the same job's words inside a page."
			>
				{#each data.fields as info (info.key)}
					<Field
						type={info.long ? 'textarea' : 'text'}
						rows={info.long ? 3 : undefined}
						label={info.label}
						id="jw-{info.key}"
						name={info.key}
						bind:value={words[info.key]}
						error={problem(info.key)}
						hint="{info.hint} Up to {info.max} characters."
					/>
				{/each}
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={problem('note')}
				id="jw-note"
				submitLabel={goLive ? 'Publish' : 'Save the draft'}
			/>
		</form>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit} hidden></form>
		<form id="unarchive-form" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
