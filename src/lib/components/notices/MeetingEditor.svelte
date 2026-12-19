<script lang="ts">
	// One meeting on the editor template (/admin/meetings/<slug>): title, day, start and end, place, who it is for and a
	// short note in the shared block editor. Publish puts it in For you and calendar feeds.
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Card, Field, FormLayout } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import MarkedNames from '#lib/components/minors/MarkedNames.svelte';
	import { BlockEditor, SaveSheet, useUnsavedGuard } from '#lib/editor/index.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { MEETING_BLOCKS, PLACE_MAX } from '#lib/meetings.js';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';
	import type { PageData } from '../../../routes/(admin)/admin/meetings/[slug]/$types';

	type Values = {
		title: string;
		body: string;
		date: string;
		start: string;
		end: string;
		place: string;
		audience: string;
	};
	type FormShape = {
		message?: string;
		field?: string;
		updatedAt?: string;
		values?: Values;
	} | null;

	let { data, form }: { data: PageData; form: unknown } = $props();
	const f = $derived(form as FormShape);

	const fromData = (): Values => ({
		title: data.doc.title,
		body: data.doc.body,
		date: data.doc.date,
		start: data.doc.start,
		end: data.doc.end,
		place: data.doc.place,
		audience: data.doc.audience
	});
	let saved = $state(untrack(fromData));
	let v = $state(untrack(() => (form as FormShape)?.values ?? fromData()));
	let note = $state('');
	let base = $state(untrack(() => data.doc.updatedAt));
	let tab = $state<'write' | 'preview'>('write');
	let mode = $state<'rich' | 'markdown'>('rich');
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);

	const archived = $derived(data.doc.status === 'archived');
	const dirty = $derived((Object.keys(saved) as (keyof Values)[]).some((k) => v[k] !== saved[k]));
	const guard = useUnsavedGuard(() => dirty);
	const dstate = $derived(
		docState({
			doc: { status: data.doc.status, hasChanges: data.doc.hasChanges },
			dirty,
			hasBuiltIn: false
		})
	);
	const acts = $derived(barActions(dstate.key, { canPublish: true, hasPreview: true }));
	const savedLine = $derived(`Last edited by ${data.doc.updatedBy}, ${fmtAgo(data.doc.updatedAt)}`);
	const sendForm = (id: string) => (document.getElementById(id) as HTMLFormElement).requestSubmit();
	const openSave = async (live: boolean) => {
		goLive = live;
		// Nothing has been published yet, so there is no change to describe.
		if (!data.doc.published) {
			note = live ? 'First version' : 'Draft';
			await tick();
			sendForm('meeting-form');
			return;
		}
		saveOpen = true;
	};
	const menu = $derived(
		archived
			? []
			: [
					...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
					{ label: 'Archive', onselect: () => sendForm('archive-form'), danger: true }
				]
	);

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
				if (d?.restored) v = fromData();
				saved = { ...v };
				base = d?.updatedAt ?? data.doc.updatedAt;
				await update({ reset: false, invalidateAll: false });
			} else {
				saveOpen = false;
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
		unarchive: 'Brought back from the archive'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	measure="960px"
	title={saved.title || 'Meeting'}
	back={{ href: '/my/events?tab=meetings', label: 'All meetings' }}
	bar={{
		state: dstate,
		actions: acts,
		saved: dirty ? '' : savedLine,
		onSaveDraft: () => openSave(false),
		onPublish: () => openSave(true),
		preview: { onclick: () => (tab = 'preview') },
		archived: { label: 'Bring it back', onclick: () => sendForm('unarchive-form') },
		menu,
		busy: submitting
	}}
>
	{#if archived}
		<Notice>This is in the archive, so nobody sees it. Bring it back to edit it again.</Notice>
		{#if f?.message && !f.updatedAt}<Notice bad>{f.message}</Notice>{/if}
		<form id="unarchive-form" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>
	{:else}
		{#if f?.message && !f.updatedAt}<Notice bad>{f.message}</Notice>{/if}
		<form id="meeting-form" method="POST" action="?/save" use:enhance={submit}>
			<input type="hidden" name="baseUpdatedAt" value={base} />
			<input type="hidden" name="body" value={v.body} />
			<input type="hidden" name="publish" value={goLive ? '1' : '0'} />

			<FormLayout wide lede="When and where, who it is for, and a short note if it helps.">
				<Field
					label="Title"
					id="mt-title"
					name="title"
					maxlength={120}
					bind:value={v.title}
					error={f?.field === 'title' ? f.message : null}
				/>
				<div class="form-row">
					<Field
						type="date"
						label="Day"
						id="mt-date"
						name="date"
						bind:value={v.date}
						error={f?.field === 'date' ? f.message : null}
					/>
					<Field
						label="Place"
						id="mt-place"
						name="place"
						maxlength={PLACE_MAX}
						bind:value={v.place}
						error={f?.field === 'place' ? f.message : null}
					/>
				</div>
				<div class="form-row">
					<Field
						type="time"
						label="Starts"
						id="mt-start"
						name="start"
						bind:value={v.start}
						error={f?.field === 'start' ? f.message : null}
					/>
					<Field
						type="time"
						label="Ends"
						id="mt-end"
						name="end"
						bind:value={v.end}
						error={f?.field === 'end' ? f.message : null}
					/>
				</div>
				<Field
					type="select"
					label="Who is it for?"
					id="mt-audience"
					name="audience"
					bind:value={v.audience}
					options={data.audiences}
					error={f?.field === 'audience' ? f.message : null}
				/>
				<BlockEditor
					bind:value={v.body}
					bind:tab
					bind:mode
					blocks={[...MEETING_BLOCKS]}
					previewTitle={v.title || 'Meeting'}
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={null}
				id="mt-note"
				kind="meeting"
				submitLabel={goLive ? 'Publish' : 'Save the draft'}
			/>
		</form>
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit} hidden></form>
	{/if}

	<!-- The cards under the form keep the form's measure, so nothing is wider than what is above it. -->
	<div class="head-col" style:--head-m="960px">
		{#if !archived && data.doc.published}
			<Card title="Answers" figure={`${data.answers.yes.length} coming`}>
				{#if data.answers.yes.length}
					<MarkedNames
						lead="Coming:"
						join=","
						under18={data.under18}
						people={data.answers.yes.map((name) => ({ name }))}
					/>
				{/if}
				{#if data.answers.no.length}
					<MarkedNames
						lead="Can't:"
						join=","
						under18={data.under18}
						people={data.answers.no.map((name) => ({ name }))}
					/>
				{/if}
				{#if !data.answers.yes.length && !data.answers.no.length}
					<p>Nobody has answered yet.</p>
				{/if}
			</Card>
		{/if}
		<HistoryTable
			revisions={data.revisions}
			words={actionWords}
			{submit}
			busy={submitting}
			restorable={(r) => !archived && r.action !== 'archive' && r.action !== 'unarchive'}
		/>
	</div>
</ContentEditor>
