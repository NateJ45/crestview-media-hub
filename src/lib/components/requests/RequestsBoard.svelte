<script lang="ts">
	// Media requests. Leaders (requests.manage) get the board: New, Accepted, In progress,
	// Delivered and a folded "Not this time". Drag a card, or use its Move menu (WCAG 2.5.7);
	// any stage can go to any other, so a move happens at once with Undo. A card opens a sheet
	// with the details, the pictures, who has it, the note the requester reads, and, for an AV
	// request, "Make a draft event" (Events rota) or, for photos, "Make a shoot" (shoot board).
	// Everyone else (church staff) sees only their own requests. A due day is a calm line, never
	// red. Nothing here emails anyone.
	import { enhance } from '$app/forms';
	import {
		Button,
		EmptyState,
		Field,
		Segmented,
		Sheet,
		StageBoard
	} from '#lib/components/ui/index.js';
	import type { Stage } from '#lib/stage-board.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import MyRequests from '#lib/components/requests/MyRequests.svelte';
	import { postMove } from '#lib/stage-board-client.js';
	import {
		KIND_WORDS,
		REQUEST_STAGES,
		STAGE_WORDS,
		type RequestKind,
		type RequestStage
	} from '#lib/media-requests.js';
	import type { ActionData, PageData } from '../../../routes/(admin)/admin/requests/$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	type Card = NonNullable<(typeof data)['board']>['cards'][number];

	const stages: Stage[] = [
		{ id: 'new', label: 'New', sem: 'stage-new', hint: 'Waiting for a leader' },
		{ id: 'accepted', label: 'Accepted', sem: 'stage-contacted', hint: 'A leader said yes' },
		{ id: 'doing', label: 'In progress', sem: 'stage-tried', hint: 'Someone is on it' },
		{ id: 'delivered', label: 'Delivered', sem: 'stage-joined', hint: 'Done and handed over' },
		{
			id: 'declined',
			label: 'Not this time',
			collapsed: true,
			sem: 'stage-closed',
			hint: 'Could not take it on'
		}
	];

	let view = $state('board');
	let askOpen = $state(false);
	let sel = $state<Card | null>(null);
	let panel = $state(false);
	let busy = $state(false);
	let stage = $state<string>('new');
	let answer = $state('');
	let assignee = $state('');

	const open = (c: Card) => {
		sel = c;
		stage = c.stage;
		answer = c.answer;
		assignee = c.assigneeKey;
		panel = true;
	};
	const save = (c: Card, to: string) => postMove('?/move', { id: c.id, stage: to });
	const stageOptions = REQUEST_STAGES.map((s) => ({
		value: s,
		label: STAGE_WORDS[s as RequestStage]
	}));
	const peopleOptions = $derived([
		{ value: '', label: 'Nobody yet' },
		...(data.board?.people ?? [])
	]);
	const waiting = $derived((data.board?.cards ?? []).filter((c) => c.stage === 'new').length);
</script>

{#if data.board}
	<div class="seg">
		<Segmented
			name="req-view"
			legend="Which requests"
			options={[
				{ value: 'board', label: 'Board' },
				{ value: 'mine', label: 'My requests' }
			]}
			bind:value={view}
		/>
	</div>
{/if}

{#if data.board && view === 'board'}
	<div class="seg">
		<Button type="button" icon="plus" onclick={() => (askOpen = true)}>Ask for something</Button>
	</div>
	<StageBoard
		label="Media requests"
		{stages}
		cards={data.board.cards}
		undo
		cardLabel={(c: Card) => c.title}
		onmove={save}
	>
		{#snippet card(c: Card)}
			<div class="rc">
				<button type="button" class="title" onclick={() => open(c)}>{c.title}</button>
				<p class="meta">{KIND_WORDS[c.kind as RequestKind]}. From {c.from}</p>
				{#if c.due}<p class="meta">{c.due}</p>{/if}
				{#if c.assignee}<p class="meta">With {c.assignee}</p>{/if}
			</div>
		{/snippet}
		{#snippet nothingYet()}
			<EmptyState compact title="No requests yet" icon="mail">
				When someone asks the Media Team for work, it appears here.
			</EmptyState>
		{/snippet}
	</StageBoard>

	<Sheet bind:open={panel} title={sel?.title ?? 'Request'}>
		{#if sel}
			<div class="stack">
				{#if form?.message}<Notice bad>{form.message}</Notice>{/if}
				<p class="meta">
					{KIND_WORDS[sel.kind as RequestKind]}. From {sel.from}.
					{#if sel.event}Event: {sel.event}.{/if}
					{#if sel.due}{sel.due}.{/if}
				</p>
				{#if sel.details}<p class="details">{sel.details}</p>{/if}
				{#if sel.files.length}
					<p class="files">
						{#each sel.files as f (f.id)}
							<a href="/requests-file/{f.id}" target="_blank" rel="noopener">{f.name}</a>
						{/each}
					</p>
				{/if}
				<form
					id="req-update"
					method="POST"
					action="?/update"
					class="stack"
					use:enhance={() => {
						busy = true;
						return async ({ update, result }) => {
							await update({ reset: false });
							if (result.type === 'success') panel = false;
							busy = false;
						};
					}}
				>
					<input type="hidden" name="id" value={sel.id} />
					<Field
						label="Stage"
						id="req-stage"
						name="stage"
						type="select"
						options={stageOptions}
						bind:value={stage}
					/>
					<Field
						label="Who has it"
						id="req-assignee"
						name="assignee"
						type="select"
						options={peopleOptions}
						bind:value={assignee}
					/>
					<Field
						label="Note for the requester"
						id="req-answer"
						name="answer"
						type="textarea"
						rows={3}
						max={600}
						bind:value={answer}
						hint="They read this on their Requests page. Where to find the finished work, or why not."
						optional
					/>
				</form>
				<div class="makes">
					{#if sel.eventId}
						<a href="/admin/events">See the draft event</a>
					{:else if sel.kind === 'av' && sel.eventDate && data.canMakeEvent}
						<form method="POST" action="?/makeEvent" use:enhance>
							<input type="hidden" name="id" value={sel.id} />
							<Button type="submit" variant="secondary" size="sm">Make a draft event</Button>
						</form>
					{/if}
					{#if sel.shootId}
						<a href="/admin/shoots">See the shoot</a>
					{:else if sel.kind === 'photos' && sel.eventDate && data.canMakeShoot}
						<form method="POST" action="?/makeShoot" use:enhance>
							<input type="hidden" name="id" value={sel.id} />
							<Button type="submit" variant="secondary" size="sm">Make a shoot</Button>
						</form>
					{/if}
					<form method="POST" action="?/archive" use:enhance>
						<input type="hidden" name="id" value={sel.id} />
						<Button type="submit" variant="quiet" size="sm" aria-label="Archive {sel.title}">
							Archive
						</Button>
					</form>
				</div>
			</div>
		{/if}
		{#snippet footer()}
			<Button type="submit" form="req-update" disabled={busy}>
				{busy ? 'Saving...' : 'Save changes'}
			</Button>
			<Button type="button" variant="secondary" onclick={() => (panel = false)}>Close</Button>
		{/snippet}
	</Sheet>
{/if}

{#if !data.board || view === 'mine'}
	<MyRequests mine={data.mine} {form} />
{:else}
	<MyRequests mine={[]} {form} bind:open={askOpen} showList={false} showAsk={false} />
{/if}

<style>
	.seg {
		display: flex;
		justify-content: flex-end;
		margin-block-end: var(--s-5);
	}
	.rc {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
	}
	.title {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		text-align: start;
		cursor: pointer;
	}
	.meta {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.details {
		margin: 0;
		white-space: pre-line;
	}
	.files,
	.makes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4);
		align-items: center;
		margin: 0;
	}
</style>
