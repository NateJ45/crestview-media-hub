<script lang="ts">
	// A document's history as a list, for a narrow column (the page editor's rail): one row per
	// change with the sentence of what happened ("Sam published Home"), when, the note they
	// left, and a worded "Bring this back" on every row that holds words. Same props and the same
	// `?/restore` post as `HistoryTable`, which stays the wide form.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button } from '#lib/components/ui/index.js';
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
		words: Record<string, string>;
		submit: SubmitFunction;
		busy?: boolean;
		thing?: string;
		restorable?: (r: Rev) => boolean;
	} = $props();
</script>

<ol class="hl" data-tour="history">
	{#each revisions as r (r.id)}
		<li>
			<div class="w">
				<p class="s">{historySentence(r, { words, thing })}</p>
				<p class="m">
					<time datetime={r.editedAt}>{fmtStamp(r.editedAt)}</time>
					{#if r.note}<span aria-hidden="true">·</span> {r.note}{/if}
				</p>
			</div>
			{#if restorable(r)}
				<form method="POST" action="?/restore" use:enhance={submit}>
					<Button
						type="submit"
						name="revision"
						value={String(r.id)}
						variant="quiet"
						size="sm"
						disabled={busy}
						aria-label="Bring back the version from {fmtStamp(r.editedAt)}"
					>
						Bring back
					</Button>
				</form>
			{/if}
		</li>
	{/each}
</ol>

<style>
	.hl {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.w {
		flex: 1;
		min-width: 0;
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.s {
		font-weight: var(--w-medium);
	}
	.m {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
