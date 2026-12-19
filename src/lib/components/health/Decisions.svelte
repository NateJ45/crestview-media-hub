<script lang="ts">
	// "Decisions": each with its owner, date, a status Badge (Open, Agreed, Done, Dropped) and
	// note, then Edit and Archive (archived, never deleted). Adding or editing opens ONE Sheet
	// (a side panel from 1024px, a bottom sheet on phones), so the card is a list, not a form.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Badge, Button, Sheet } from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
	import DecisionForm from './DecisionForm.svelte';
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
	let open = $state(false);
	/** The decision being edited; undefined while adding a new one. */
	let editing = $state<Decision | undefined>();

	function edit(d?: Decision) {
		editing = d;
		open = true;
	}
	function saved(message: string) {
		open = false;
		toast.show({ message, tone: 'ok' });
	}
</script>

{#if decisions.length === 0}
	<p class="hl-calm">Nothing on the list yet.</p>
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
					<Button variant="quiet" size="sm" icon="edit" onclick={() => edit(d)}>
						Edit<span class="visually-hidden">: {d.title}</span>
					</Button>
					<form
						method="POST"
						action="?show=health&/archiveDecision"
						use:busyEnhance={{ busy: (b) => (archiving = b ? d.id : '') }}
					>
						<input type="hidden" name="id" value={d.id} />
						<Button type="submit" variant="quiet" size="sm" busy={archiving === d.id}>
							Archive<span class="visually-hidden">: {d.title}</span>
						</Button>
					</form>
				</div>
			</li>
		{/each}
	</ul>
{/if}
<div class="add">
	<Button variant="secondary" size="sm" icon="plus" onclick={() => edit()}>Add a decision</Button>
</div>

<Sheet bind:open title={editing ? 'Edit the decision' : 'Add a decision'} side="right">
	{#if open}
		{#key editing?.id ?? 'new'}
			<DecisionForm decision={editing} {answer} onsaved={saved} />
		{/key}
	{/if}
</Sheet>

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
	}
</style>
