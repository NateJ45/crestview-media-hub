<script lang="ts">
	// One list of training links, edited with the shared ListEditor inside EditorFrame. Save
	// keeps a draft (readers still see the published list); Publish makes it live. The code
	// list is the starting point until someone saves, and the fallback if a saved list is ever
	// invalid, so no screen goes empty. Earlier versions come back from the history.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, FormLayout, Hidden } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import ListEditor from '#lib/components/content/ListEditor.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { linkList, type LinkItem } from '#lib/training-links.js';
	import { fmtAgo, lastSaved } from '../../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		noteProblem?: boolean;
		problems?: Record<string, Record<string, string>>;
		updatedAt?: string;
		restored?: boolean;
		items?: LinkItem[];
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const def = $derived(linkList(data.list.key)!);

	let items = $state<LinkItem[]>(
		untrack(
			() => ((form as FormShape)?.items as LinkItem[] | undefined) ?? (data.items as LinkItem[])
		)
	);
	let saved = $state(untrack(() => JSON.stringify(data.items)));
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let publishing = $state(false);
	let submitting = $state(false);

	const dirty = $derived(JSON.stringify(items) !== saved);
	const guard = useUnsavedGuard(() => dirty);

	const statusLine = $derived(
		dirty
			? 'You have changes that are not saved.'
			: data.doc
				? `${lastSaved(data.doc.updatedAt)}.`
				: 'Using the built-in list until you save.'
	);
	const frameState = $derived(
		!data.doc?.published
			? { label: data.doc ? 'Draft' : 'Built-in list', tone: 'neutral' as const }
			: data.doc.hasChanges
				? { label: 'Live, with changes waiting', tone: 'info' as const }
				: { label: 'Live', tone: 'ok' as const }
	);
	const menu = $derived(data.revisions.length ? [{ label: 'History', href: '#history' }] : []);

	const newItem = (): LinkItem => ({
		id: globalThis.crypto.randomUUID(),
		...Object.fromEntries(
			data.list.fields.map((fl) => [fl.key, fl.type === 'checkbox' ? false : ''])
		)
	});

	function ask(publish: boolean) {
		publishing = publish;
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
				if (d?.restored) items = data.items as LinkItem[];
				saved = JSON.stringify(items);
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
				saveOpen = result.type === 'failure' && !!(result.data as FormShape)?.noteProblem;
			}
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Started',
		save: 'Saved',
		publish: 'Went live',
		restore: 'Brought back an older version'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

{#snippet primary()}
	{#if dirty || !data.doc?.published || data.doc.hasChanges}
		<Button type="button" onclick={() => ask(true)} disabled={submitting}>Publish</Button>
	{/if}
	{#if dirty}
		<Button type="button" variant="secondary" onclick={() => ask(false)} disabled={submitting}>
			Save draft
		</Button>
	{/if}
{/snippet}

<ContentEditor
	title={data.list.title}
	back={{ href: '/admin/content/links', label: 'Training links' }}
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
		visibility="Everyone who uses the hub sees the published list ({def.where}). Saving a draft changes nothing for them until you publish."
		label="About this list"
	>
		{#if f?.message}<Notice bad={!!f.problems || f.stale || f.noteProblem}>{f.message}</Notice>{/if}

		<form method="POST" action={publishing ? '?/publish' : '?/save'} use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />
			<FormLayout
				wide
				lede="{data.list.hint} Each link opens the other site's own page: nothing is copied here."
			>
				<ListEditor
					bind:items
					fields={data.list.fields}
					itemLabel={def.itemLabel}
					{newItem}
					problems={f?.problems}
					name="items"
					addLabel="Add a link"
					uid="tl"
				/>
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.noteProblem ? f.message : null}
				id="tl-note"
				submitLabel={publishing ? 'Publish' : 'Save draft'}
			/>
		</form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
