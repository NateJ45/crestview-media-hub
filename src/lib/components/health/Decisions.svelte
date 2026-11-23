<script lang="ts">
	// "Decisions": each with its owner, date, a status Badge (Open, Agreed, Done, Dropped) and
	// note, an Edit disclosure and Archive (archived, never deleted); "Add a decision" last.
	import { enhance } from '$app/forms';
	import { Badge, Button } from '#lib/components/ui/index.js';
	import DecisionForm from './DecisionForm.svelte';
	import Disclose from './Disclose.svelte';
	import { STATUS_WORDS, type Answer, type StatusKey } from './answer.js';
	import { fmtDay } from './dates.js';
	import './health.css';

	type Decision = {
		id: string;
		title: string;
		owner: string;
		by: string;
		status: string;
		note: string;
	};
	let { decisions, answer }: { decisions: Decision[]; answer: Answer | null } = $props();

	const statusOf = (s: string) => STATUS_WORDS[(s in STATUS_WORDS ? s : 'open') as StatusKey];
	let archiving = $state('');
</script>

{#if decisions.length === 0}
	<p class="hl-calm">Nothing on the list yet. Add the first decision below.</p>
{:else}
	<ul class="list">
		{#each decisions as d (d.id)}
			{@const s = statusOf(d.status)}
			<li>
				<div class="head">
					<strong>{d.title}</strong>
					<Badge tone={s.tone}>{s.label}</Badge>
				</div>
				<p class="meta">
					{d.owner ? `Owner: ${d.owner}` : 'No owner yet'}{d.by ? `, by ${fmtDay(d.by)}` : ''}
				</p>
				{#if d.note}<p class="note">{d.note}</p>{/if}
				<div class="actions">
					<Disclose label="Edit">
						<DecisionForm decision={d} {answer} />
					</Disclose>
					<form
						method="POST"
						action="?/archiveDecision"
						use:enhance={() => {
							archiving = d.id;
							return async ({ update }) => {
								await update();
								archiving = '';
							};
						}}
					>
						<input type="hidden" name="id" value={d.id} />
						<Button type="submit" variant="quiet" size="sm" disabled={archiving === d.id}>
							{archiving === d.id ? 'Archiving...' : 'Archive'}
						</Button>
					</form>
				</div>
			</li>
		{/each}
	</ul>
{/if}
<div class="add">
	<Disclose label="Add a decision" open={decisions.length === 0}>
		<DecisionForm {answer} />
	</Disclose>
</div>

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		padding: var(--s-3) 0;
		border-top: 1px solid var(--ln);
	}
	li:first-child {
		border-top: 0;
		padding-top: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		color: var(--ink);
	}
	.meta,
	.note {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		color: var(--ink);
		font-size: var(--t-base);
		max-width: 62ch;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.add {
		margin-top: var(--s-4);
		border-top: 1px solid var(--ln);
		padding-top: var(--s-4);
	}
</style>
