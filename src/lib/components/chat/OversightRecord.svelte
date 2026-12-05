<script lang="ts">
	// The record on Chat oversight (team chat step 4, DESIGN.md "Reports and chat oversight"): the
	// latest taken-down and hidden messages as quoted cards, each with its room, the words "Taken
	// down by the writer" or "Hidden by a leader" and how long ago. A hidden one offers Show again
	// (`?/unhide`, `chat.moderate`, re-checked by the action). Never who wrote it, nothing red.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { snippetOf } from '#lib/chat.js';
	import type { OversightRecord } from '#lib/server/chat.js';
	import Badge from '../ui/Badge.svelte';
	import Button from '../ui/Button.svelte';
	import EmptyState from '../ui/EmptyState.svelte';

	let {
		record,
		moderate,
		ago
	}: {
		record: OversightRecord[];
		/** May bring a hidden message back (`chat.moderate`). */
		moderate: boolean;
		/** "5 minutes ago", the admin area's own words. */
		ago: (iso: string) => string;
	} = $props();

	let busyId = $state<number | null>(null);
</script>

{#if record.length}
	<ul class="rec">
		{#each record as m (m.id)}
			<li>
				<div class="head">
					<a href={m.href}>{m.roomTitle}</a>
					<Badge tone="neutral">
						{m.state === 'hidden' ? 'Hidden by a leader' : 'Taken down by the writer'}
					</Badge>
					<span class="when">{ago(m.when)}</span>
				</div>
				<blockquote>{snippetOf(m.words, 400)}</blockquote>
				{#if m.state === 'hidden' && moderate}
					<form
						method="POST"
						action="?/unhide"
						use:busyEnhance={{ toast: true, busy: (b) => (busyId = b ? m.id : null) }}
					>
						<input type="hidden" name="id" value={m.id} />
						<Button type="submit" variant="quiet" size="sm" icon="history" busy={busyId === m.id}>
							Show again
						</Button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<EmptyState title="Nothing taken down or hidden" icon="check">
		When a writer takes a message down or a leader hides one, the words stay here for leaders.
	</EmptyState>
{/if}

<style>
	.rec {
		display: grid;
		gap: var(--s-3);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rec li {
		display: grid;
		gap: var(--s-2);
		padding-block-end: var(--s-3);
		border-block-end: 1px solid var(--ln);
	}
	.rec li:last-child {
		border-block-end: 0;
		padding-block-end: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.head a {
		color: var(--ink);
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.when {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	blockquote {
		margin: 0;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		border-inline-start: var(--ring-w-3) solid var(--ln2);
		color: var(--ink2);
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	form {
		justify-self: start;
	}
</style>
