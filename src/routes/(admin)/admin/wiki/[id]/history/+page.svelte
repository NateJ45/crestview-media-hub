<script lang="ts">
	// A guide's saved versions, newest first, on the editor template. Opening a row shows that
	// version as the team would read it and a line diff against the current words; "Restore
	// this version" makes it current again, live at once, by adding a new version (the old ones stay).
	import { enhance } from '$app/forms';
	import { Button, Card, DataTable, Sheet } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import VersionDiff from '#lib/components/content/VersionDiff.svelte';
	import BlockBody from '#lib/editor/BlockBody.svelte';
	import { inSentence, savedBy } from '#lib/wiki/when.js';
	import { fmtAgo } from '../../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const result = $derived(form as { ok?: boolean; message?: string } | null);

	const exact = new Intl.DateTimeFormat('en-US', {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'America/New_York'
	});
	const when = (iso: string) => {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? iso : exact.format(d);
	};

	let restoreRev = $state<number | null>(null);
	let restoreOpen = $state(false);
	let busy = $state(false);
	const restoring = $derived(data.revisions.find((r) => r.id === restoreRev) ?? null);

	const submit = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
			restoreOpen = false;
		};
	};
	function askRestore(id: number) {
		restoreRev = id;
		restoreOpen = true;
	}

	type Rev = (typeof data.revisions)[number];
	const columns: Column<Rev>[] = [
		{ key: 'when', label: 'Saved', value: (r) => `${when(r.editedAt)}, ${fmtAgo(r.editedAt)}` },
		{ key: 'who', label: 'Who', value: (r) => savedBy(r.editedBy) },
		{ key: 'note', label: 'Note', value: (r) => r.note ?? '' },
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			value: (r) =>
				r.id === data.currentRevisionId
					? 'Current'
					: data.viewing?.revision.id === r.id
						? 'Looking at this one'
						: '',
			tone: (r) => (r.id === data.currentRevisionId ? 'info' : 'neutral')
		},
		{ key: 'act', label: 'Restore', type: 'actions' }
	];
	const canRestoreViewed = $derived(
		!!data.viewing && data.viewing.revision.id !== data.currentRevisionId
	);
</script>

{#snippet primary()}
	{#if data.viewing && canRestoreViewed}
		<Button type="button" onclick={() => askRestore(data.viewing!.revision.id)}>
			Restore this version
		</Button>
	{/if}
{/snippet}

<ContentEditor
	title="History"
	back={{ href: `/admin/wiki/${data.page.id}`, label: 'Back to editing' }}
	status="Every published version of “{data.page.title}” is kept here, not each draft save. {data
		.revisions.length} kept."
	{primary}
>
	{#if result?.message}<Notice bad={!result.ok}>{result.message}</Notice>{/if}

	{#if data.viewing}
		{@const v = data.viewing}
		<section id="version" aria-labelledby="view-h">
			<Card title="The version from {when(v.revision.editedAt)}" titleId="view-h">
				<p>
					{savedBy(v.revision.editedBy)}{v.revision.note ? `. ${v.revision.note}` : ''}
				</p>
				<h3>{v.revision.title}</h3>
				{#if v.revision.summary}<p>{v.revision.summary}</p>{/if}
				<div class="measure">
					<BlockBody doc={v.doc} interactive={false} places={false} />
				</div>
			</Card>
		</section>
		<Card title="What restoring this version would change">
			{#if v.sameAsNow}
				<p>The words are the same as the guide has now.</p>
			{:else}
				<VersionDiff diff={v.diff} stats={v.stats} />
			{/if}
		</Card>
	{/if}

	<DataTable
		{columns}
		rows={data.revisions}
		rowKey={(r) => r.id}
		caption="Saved versions"
		href={(r) => `?rev=${r.id}#version`}
	>
		{#snippet actions(r)}
			{#if r.id !== data.currentRevisionId}
				<Button type="button" variant="quiet" onclick={() => askRestore(r.id)}>
					Restore this version
				</Button>
			{/if}
		{/snippet}
	</DataTable>
</ContentEditor>

<Sheet bind:open={restoreOpen} title="Restore this version?">
	{#if restoring}
		<form id="restore-form" method="POST" action="?/restore" use:enhance={submit}>
			<p>
				The guide goes back to the words it had {inSentence(fmtAgo(restoring.editedAt))}
				({when(restoring.editedAt)}), by {restoring.editedBy}. Where it sits in the list does not
				change.
			</p>
			<p>
				Nothing is lost. The words it has now stay in this list as a version, so you can go back
				again.
			</p>
			{#if data.page.hasDraft}
				<p>
					This replaces the changes you saved but have not published, and the restored words go live
					at once.
				</p>
			{:else if !data.page.neverPublished}
				<p>The restored words go live at once.</p>
			{/if}
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="restore-form" name="rev" value={restoring?.id} disabled={busy}>
			Yes, restore it
		</Button>
		<Button type="button" variant="secondary" onclick={() => (restoreOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>
