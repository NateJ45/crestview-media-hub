<script lang="ts">
	// The history of one document: what happened (a sentence naming who), when, the note they left, and a worded
	// "Bring this back" on every row that holds words. Used under the checklist, team news and
	// email editors. Restoring posts to `?/restore` with the revision id; archive and bring-back
	// rows have nothing to restore.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, DataTable } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { historySentence } from '#lib/history-words.js';
	import { fmtStamp } from '../../../routes/(admin)/admin/format.js';

	type Rev = {
		id: string | number;
		action: string;
		note?: string | null;
		editedBy: string;
		editedAt: string;
	};

	let {
		revisions,
		words,
		submit,
		busy = false,
		thing,
		restorable = (r: Rev) => r.action !== 'archive' && r.action !== 'unarchive'
	}: {
		revisions: Rev[];
		/** What each action is called ("save" -> "Saved"). */
		words: Record<string, string>;
		submit: SubmitFunction;
		busy?: boolean;
		/** What the document is called ("Home page"): the sentence names it. */
		thing?: string;
		restorable?: (r: Rev) => boolean;
	} = $props();

	// The first column is one sentence ("Sam published Home page"): first names only, from
	// `history-words.ts`; the page's own `words` still win for the verb.
	const columns: Column<Rev>[] = [
		{ key: 'what', label: 'What happened', value: (r) => historySentence(r, { words, thing }) },
		{ key: 'when', label: 'When', value: (r) => fmtStamp(r.editedAt) },
		{ key: 'note', label: 'Note', value: (r) => r.note ?? '' },
		{ key: 'act', label: 'Bring back', type: 'actions' }
	];
</script>

{#if revisions.length}
	<section id="history" data-tour="history">
		<Card
			pad="flush"
			title="History"
			figure="{revisions.length} change{revisions.length === 1 ? '' : 's'}"
		>
			<DataTable {columns} rows={revisions} rowKey={(r) => r.id} caption="History of changes">
				{#snippet actions(r)}
					{#if restorable(r)}
						<form method="POST" action="?/restore" use:enhance={submit}>
							<Button
								type="submit"
								name="revision"
								value={String(r.id)}
								variant="secondary"
								size="sm"
								disabled={busy}
							>
								Bring this back
							</Button>
						</form>
					{/if}
				{/snippet}
			</DataTable>
		</Card>
	</section>
{/if}

<style>
	/* Under a form, never touching it: the same gutter as between any two cards. */
	section:not(:first-child) {
		margin-top: var(--gutter);
	}
</style>
