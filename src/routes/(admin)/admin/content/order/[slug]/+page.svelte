<script lang="ts">
	// One service's usual order, as a list: each item has its part of the service, a title, a
	// kind and a short cue for every job. Publish makes it what the order page, This Sunday and
	// the next live run use; "Save as a draft" (in More) keeps a draft. Earlier versions can be
	// brought back from the history.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, FormLayout, Tabs } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import ListEditor from '#lib/components/content/ListEditor.svelte';
	import type { ListField } from '#lib/components/content/list-editor.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { KINDS } from '#lib/content/order.js';
	import { JOB_NAMES } from '#lib/cue-grid.js';
	import { cueKey, newOrderItemId, ORDER_LIMITS, type OrderRow } from '#lib/order-doc.js';
	import { fmtAgo, lastSaved } from '../../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		field?: string;
		stale?: boolean;
		updatedAt?: string;
		restored?: boolean;
		problems?: Record<string, Record<string, string>>;
		rows?: OrderRow[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);

	const copy = (r: OrderRow[]): OrderRow[] => JSON.parse(JSON.stringify(r));
	let saved = $state(untrack(() => JSON.stringify(data.rows)));
	let rows = $state<OrderRow[]>(untrack(() => copy((form as FormShape)?.rows ?? data.rows)));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);

	const dirty = $derived(JSON.stringify(rows) !== saved);
	const guard = useUnsavedGuard(() => dirty);

	const fields = $derived<ListField[]>([
		{
			key: 'section',
			label: 'Part of the service',
			type: 'text',
			required: true,
			max: ORDER_LIMITS.section,
			hint: 'The part of the service, like Gathering. Items next to each other with the same part are grouped.'
		},
		{
			key: 'title',
			label: 'Title',
			type: 'text',
			required: true,
			max: ORDER_LIMITS.title
		},
		{
			key: 'kind',
			label: 'Kind of item',
			type: 'select',
			required: true,
			options: KINDS.map((k) => ({ value: k.key, label: k.label }))
		},
		...data.jobs.map((j): ListField => ({
			key: cueKey(j),
			label: JOB_NAMES[j],
			type: 'text',
			max: ORDER_LIMITS.cue,
			hint: 'What this job does here. Leave empty for nothing.'
		}))
	]);

	const newItem = (): OrderRow => {
		const last = rows.filter((r) => !r.archived).at(-1);
		const row: OrderRow = {
			id: newOrderItemId(),
			section: last?.section ?? 'Gathering',
			title: '',
			kind: 'talk'
		};
		for (const j of data.jobs) row[cueKey(j)] = '';
		return row;
	};

	const stateLabel = $derived(
		!data.doc
			? 'Built-in order'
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
					: 'The built-in order is in use until you publish.'
		}`
	);
	const frameState = $derived({
		label: stateLabel,
		tone:
			!data.doc || data.doc.status === 'draft'
				? ('neutral' as const)
				: data.doc.hasChanges
					? ('warn' as const)
					: ('ok' as const)
	});
	const menu = $derived([
		...(clean ? [] : [{ label: 'Save as a draft', onselect: () => openSave(false) }]),
		...(data.doc?.hasChanges && !dirty
			? [
					{
						label: 'Publish the saved draft',
						onselect: () => (document.getElementById('pub-form') as HTMLFormElement).requestSubmit()
					}
				]
			: []),
		...(data.revisions.length ? [{ label: 'History', href: '#history' }] : [])
	]);

	function openSave(live: boolean) {
		goLive = live;
		saveOpen = true;
	}

	const submit: SubmitFunction = ({ formData }) => {
		// Set here rather than as hidden inputs (the list itself needs script anyway).
		formData.set('baseUpdatedAt', base);
		formData.set('publish', goLive ? '1' : '0');
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as { updatedAt?: string; restored?: boolean } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				// The server may have given new items their permanent ids: show what it kept.
				rows = copy(data.rows);
				saved = JSON.stringify(data.rows);
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
				// A problem with the note keeps the sheet open; a problem beside an item closes it.
				saveOpen = result.type === 'failure' && (result.data as FormShape)?.field === 'note';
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
	const tabs = [
		{ href: '/admin/content/order/traditional', label: 'Traditional' },
		{ href: '/admin/content/order/contemporary', label: 'Contemporary' }
	];
</script>

<svelte:window onbeforeunload={guard.onUnload} />

{#snippet primary()}
	{#if !clean}
		<Button type="button" onclick={() => openSave(true)} disabled={submitting}>Publish</Button>
	{/if}
{/snippet}

<ContentEditor
	title="Usual order: {data.service}"
	back={{ href: '/admin/content', label: 'All content' }}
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
		visibility="The team sees this on the order page, This Sunday and in live runs. This week's order of worship, when it comes in, replaces it for that Sunday."
		label="About this order"
	>
		<Tabs items={tabs} current="/admin/content/order/{data.slug}" label="Service" />

		{#if f?.message}<Notice bad={!!f.field || !!f.problems || f.stale}>{f.message}</Notice>{/if}

		<form method="POST" action="?/save" use:enhance={submit}>
			<FormLayout
				wide
				lede="Each item is one step of the service. The cues say what each job does at that step. Archive an item to hide it; nothing is deleted."
			>
				<ListEditor
					bind:items={rows}
					{fields}
					itemLabel={(i) => String(i.title ?? '')}
					{newItem}
					problems={f?.problems}
					name="rows"
					addLabel="Add an item"
					uid="order"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.field === 'note' ? f.message : null}
				id="order-note"
				quick={[
					'Changed a cue',
					'Renamed an item',
					'Added an item',
					'Moved an item',
					'Archived an item'
				]}
				submitLabel={goLive ? 'Publish' : 'Save the draft'}
			/>
		</form>

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden></form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
