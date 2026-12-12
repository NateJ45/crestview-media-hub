<script lang="ts">
	// Media requests. Leaders (requests.manage) get the board: New, Accepted, In progress,
	// Delivered and a folded "Not this time". Drag a card, or use its Move menu (WCAG 2.5.7);
	// any stage can go to any other, so a move happens at once with Undo. A card opens a sheet
	// with the details, the pictures, who has it, the note the requester reads, and, for an AV
	// request, "Make a draft event" (Events rota) or, for photos, "Make a shoot" (shoot board).
	// Everyone else (church staff) sees only their own requests. A due day is a calm line, never
	// red. Nothing here emails anyone.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		Badge,
		Button,
		EmptyState,
		Field,
		Sheet,
		StageBoard,
		StatusChip
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { Stage } from '#lib/stage-board.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import MyRequests from '#lib/components/requests/MyRequests.svelte';
	import { postMove } from '#lib/stage-board-client.js';
	import { fitFrame } from '#lib/fit-frame.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		KIND_SHORT,
		KIND_WORDS,
		REQUEST_STAGES,
		STAGE_WORDS,
		stepFields,
		type RequestKind,
		type RequestStage
	} from '#lib/media-requests.js';
	import type { ActionData, PageData } from '../../../routes/(admin)/admin/requests/$types';

	let {
		data,
		form,
		view,
		askOpen = $bindable(false)
	}: {
		data: PageData;
		form: ActionData;
		/** Leaders: the board or their own requests (the page's Tabs, `?view=mine`). */
		view: 'board' | 'mine';
		/** The page header's "Ask for something" opens the form. */
		askOpen?: boolean;
	} = $props();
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
	// The sheet leads with where the request stands and the one step that usually comes next;
	// any other stage is still in the Stage field below and in the card's Move menu.
	const NEXT: Partial<Record<RequestStage, { to: RequestStage; label: string }>> = {
		new: { to: 'accepted', label: 'Accept it' },
		accepted: { to: 'doing', label: 'Start work' },
		doing: { to: 'delivered', label: 'Mark delivered' }
	};
	const semOf = (id: string) => stages.find((x) => x.id === id)?.sem ?? 'stage-closed';
	let stepping = $state(false);
	async function step(c: Card, to: RequestStage) {
		stepping = true;
		try {
			// Keeps a person or note picked in this sheet (stepFields): never dropped without a word.
			const s = stepFields(c, { assignee, answer }, to);
			await postMove(s.action, s.fields);
			panel = false;
			await invalidateAll();
			toast.show({ message: `${c.title} moved to ${STAGE_WORDS[to]}.`, tone: 'ok' });
		} catch (e) {
			toast.show({ message: e instanceof Error ? e.message : 'That did not save.', tone: 'error' });
		}
		stepping = false;
	}
</script>

{#if data.board && view === 'board'}
	<!-- From 1024px the board runs to the foot of the panel (fitFrame gives what is left of the
	     window), so its columns read as lanes, not a strip of cards over a blank area. -->
	<div class="fill" use:fitFrame>
		<StageBoard
			label="Media requests"
			{stages}
			cards={data.board.cards}
			undo
			fit
			cardLabel={(c: Card) => c.title}
			cardmenu={(c: Card) => [[{ label: 'Open', icon: 'arrow-right', onselect: () => open(c) }]]}
			onmove={save}
		>
			{#snippet card(c: Card)}
				<div class="rc">
					<button type="button" class="title" onclick={() => open(c)}>{c.title}</button>
					<p class="tags">
						<Badge>{KIND_SHORT[c.kind as RequestKind]}</Badge>
						{#if c.due}<span class="due"><Icon name="clock" size={14} />{c.due}</span>{/if}
					</p>
					<p class="who">
						<span>From {c.from}</span>
						{#if c.assignee}
							<span class="with">With {c.assignee}</span>
						{:else if c.stage !== 'delivered' && c.stage !== 'declined'}
							<span class="open">Nobody has it yet</span>
						{/if}
					</p>
				</div>
			{/snippet}
			{#snippet nothingYet()}
				<EmptyState compact title="No requests yet" icon="mail">
					When someone asks the Media Team for work, it lands here as New. Use Ask for something to
					add the first.
				</EmptyState>
			{/snippet}
		</StageBoard>
	</div>

	<Sheet bind:open={panel} title={sel?.title ?? 'Request'} side="right" size="tall" veil="light">
		{#if sel}
			{@const next = NEXT[sel.stage as RequestStage]}
			<div class="stack">
				{#if form?.message}<Notice bad>{form.message}</Notice>{/if}
				<section class="stands" aria-label="Where it stands">
					<div class="now">
						<StatusChip state={semOf(sel.stage)} label={STAGE_WORDS[sel.stage as RequestStage]} />
						<span class="who-has">
							{sel.assignee ? `With ${sel.assignee}` : 'Nobody has it yet'}
						</span>
					</div>
					{#if next}
						<div class="steps">
							<Button
								type="button"
								icon="arrow-right"
								busy={stepping}
								busyLabel="Moving"
								onclick={() => sel && step(sel, next.to)}
							>
								{next.label}
							</Button>
							{#if sel.stage === 'new'}
								<Button
									type="button"
									variant="quiet"
									disabled={stepping}
									onclick={() => sel && step(sel, 'declined')}
								>
									Not this time
								</Button>
							{/if}
						</div>
					{/if}
				</section>

				<section aria-labelledby="rq-brief">
					<h3 id="rq-brief" class="sec">The brief</h3>
					<dl class="facts">
						<div>
							<dt>Kind</dt>
							<dd>{KIND_WORDS[sel.kind as RequestKind]}</dd>
						</div>
						<div>
							<dt>From</dt>
							<dd>{sel.from}</dd>
						</div>
						{#if sel.due}<div>
								<dt>Due</dt>
								<dd>{sel.due}</dd>
							</div>{/if}
						{#if sel.event}<div>
								<dt>Event</dt>
								<dd>{sel.event}</dd>
							</div>{/if}
					</dl>
					{#if sel.details}<p class="details">{sel.details}</p>{/if}
				</section>

				{#if sel.files.length}
					<section aria-labelledby="rq-files">
						<h3 id="rq-files" class="sec">Pictures sent with it</h3>
						<ul class="files">
							{#each sel.files as f (f.id)}
								<li>
									<a href="/requests-file/{f.id}" target="_blank" rel="noopener">
										<Icon name="image" size={16} />{f.name}
									</a>
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				<section aria-labelledby="rq-update">
					<h3 id="rq-update" class="sec">Who has it and what they hear</h3>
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
						<div class="form-row">
							<Field
								label="Who has it"
								id="req-assignee"
								name="assignee"
								type="select"
								options={peopleOptions}
								bind:value={assignee}
							/>
							<Field
								label="Stage"
								id="req-stage"
								name="stage"
								type="select"
								options={stageOptions}
								bind:value={stage}
							/>
						</div>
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
				</section>

				<section aria-labelledby="rq-more">
					<h3 id="rq-more" class="sec">History and more</h3>
					<ol class="history">
						<li>Asked by {sel.from} on {sel.asked}</li>
						{#if sel.moved}
							<li>Moved to {STAGE_WORDS[sel.stage as RequestStage]} on {sel.moved}</li>
						{/if}
					</ol>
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
				</section>
			</div>
		{/if}
		{#snippet footer()}
			<Button type="submit" form="req-update" variant="secondary" disabled={busy}>
				{busy ? 'Saving...' : 'Save changes'}
			</Button>
			<Button type="button" variant="quiet" onclick={() => (panel = false)}>Close</Button>
		{/snippet}
	</Sheet>
{/if}

{#if !data.board || view === 'mine'}
	<MyRequests mine={data.mine} {form} bind:open={askOpen} />
{:else}
	<MyRequests mine={[]} {form} bind:open={askOpen} showList={false} />
{/if}

<style>
	.fill {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.fill {
			min-height: var(--fit-h, auto);
		}
	}
	.rc {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.title {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		text-align: start;
		cursor: pointer;
		overflow-wrap: break-word;
	}
	.title:hover {
		text-decoration: underline;
	}
	.title:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-xs);
	}
	.tags,
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The board keeps the card's Move menu in its bottom corner: the last line stops short of it. */
	.who {
		padding-inline-end: var(--s-8);
	}
	.due {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.with {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.open {
		color: var(--ink3);
	}
	.stands {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.now,
	.steps {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.who-has {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.sec {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
		gap: var(--s-3) var(--s-4);
		margin: 0;
	}
	.facts dt {
		color: var(--ink3);
		font-size: var(--t-xs);
	}
	.facts dd {
		margin: 0;
	}
	.details {
		margin: var(--s-3) 0 0;
		white-space: pre-line;
	}
	.files,
	.history {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.files a {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
	}
	.history {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.makes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		align-items: center;
		margin-top: var(--s-3);
	}
</style>
