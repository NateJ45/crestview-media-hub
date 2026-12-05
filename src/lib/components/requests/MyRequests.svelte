<script lang="ts">
	// "Your requests": ask the Media Team for work and follow each request's stage in words.
	// Used by /my/requests (team) and /admin/requests (leaders and church staff), so the form is
	// written once. A new request can be taken back until a leader has looked at it; after that
	// the stage and the leader's note are all there is. States are calm: nothing here is red, and
	// nothing emails anyone (a delivered request shows in For you).
	import { enhance } from '$app/forms';
	import { Button, Card, EmptyState, Field, Sheet, StatusChip } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		FILE_BYTES,
		KIND_HINTS,
		KIND_WORDS,
		MAX_FILES,
		REQUEST_KINDS,
		STAGE_REQUESTER_WORDS,
		STAGE_WORDS,
		type RequestKind,
		type RequestStage
	} from '#lib/media-requests.js';
	import { toast } from '#lib/toast.svelte.js';

	type Mine = {
		id: string;
		kind: RequestKind;
		title: string;
		details: string;
		stage: RequestStage;
		answer: string;
		files: { id: string; name: string }[];
		createdAt: string;
		asked: string;
		event: string;
		due: string;
		canWithdraw: boolean;
	};
	let {
		mine,
		form,
		open = $bindable(false),
		showList = true
	}: {
		/** The page header's "Ask for something" opens the sheet (`open`); the board view has no
		 *  list here. */
		showList?: boolean;
		mine: Mine[];
		form?: { message?: string; values?: Record<string, string> } | null;
		open?: boolean;
	} = $props();

	let busy = $state(false);
	let kind = $state<string>('graphic');
	let title = $state('');
	let details = $state('');
	let due = $state('');
	let eventDate = $state('');
	let eventTime = $state('');
	let room = $state('');
	const isEvent = $derived(kind === 'photos' || kind === 'av');
	const kinds = REQUEST_KINDS.map((k) => ({ value: k, label: KIND_WORDS[k] }));
	const tone = (s: RequestStage) =>
		s === 'delivered' ? 'ok' : s === 'declined' ? 'neutral' : s === 'new' ? 'neutral' : 'info';
	const reset = () => {
		kind = 'graphic';
		title = details = due = eventDate = eventTime = room = '';
	};
</script>

{#if !showList}
	<!-- the board page lists the requests -->
{:else if mine.length}
	<Card as="div" pad="flush">
		<ul class="list" aria-label="Your requests">
			{#each mine as r (r.id)}
				<li class="row">
					<div class="main">
						<h3>{r.title}</h3>
						<p class="meta">
							{[KIND_WORDS[r.kind], r.event ? `Event: ${r.event}` : '', r.due, `Asked ${r.asked}`]
								.filter(Boolean)
								.join(' · ')}
						</p>
						<p class="stage">{STAGE_REQUESTER_WORDS[r.stage]}</p>
						{#if r.answer}
							<p class="answer"><span class="lbl">From a leader</span>{r.answer}</p>
						{/if}
						{#if r.details}<p class="details">{r.details}</p>{/if}
						{#if r.files.length}
							<p class="files">
								{#each r.files as f (f.id)}
									<a href="/requests-file/{f.id}" target="_blank" rel="noopener">{f.name}</a>
								{/each}
							</p>
						{/if}
					</div>
					<div class="side">
						<StatusChip label={STAGE_WORDS[r.stage]} tone={tone(r.stage)} />
						{#if r.canWithdraw}
							<form method="POST" action="?/withdraw" use:enhance>
								<input type="hidden" name="id" value={r.id} />
								<Button
									type="submit"
									variant="quiet"
									size="sm"
									aria-label="Take it back: {r.title}"
								>
									Take it back
								</Button>
							</form>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</Card>
{:else}
	<div class="empty">
		<EmptyState title="No requests yet" icon="mail">
			Ask the Media Team for a graphic, a slide, a video, photos or AV for an event. You will see
			each request's stage here.
			{#snippet action()}
				<Button icon="plus" variant="secondary" onclick={() => (open = true)}>
					Ask for something
				</Button>
			{/snippet}
		</EmptyState>
	</div>
{/if}

<Sheet bind:open title="Ask the Media Team">
	<form
		id="request-form"
		method="POST"
		action="?/send"
		enctype="multipart/form-data"
		class="stack"
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') {
					open = false;
					reset();
					toast.show({ message: 'Sent. A leader will look at it.', tone: 'ok' });
				}
				busy = false;
			};
		}}
	>
		{#if form?.message}<Notice bad>{form.message}</Notice>{/if}
		<p class="next">
			A leader sees it on the Media Team's board. You follow its stage on this page, and you can
			take it back until a leader opens it. Nothing is emailed.
		</p>
		<Field
			label="What do you need?"
			id="req-kind"
			name="kind"
			type="select"
			options={kinds}
			bind:value={kind}
			hint={KIND_HINTS[kind as RequestKind]}
		/>
		<Field
			label="Title"
			id="req-title"
			name="title"
			bind:value={title}
			max={120}
			hint="Like: Youth night poster"
		/>
		<Field
			label="Details"
			id="req-details"
			name="details"
			type="textarea"
			rows={5}
			max={2000}
			bind:value={details}
			hint="What it is for, who will see it, words to include."
			optional
		/>
		<Field label="Needed by" id="req-due" name="due" type="date" bind:value={due} optional />
		{#if isEvent}
			<div class="form-row">
				<Field
					label="Event day"
					id="req-event"
					name="eventDate"
					type="date"
					bind:value={eventDate}
				/>
				<Field
					label="Starts"
					id="req-time"
					name="eventTime"
					type="time"
					bind:value={eventTime}
					optional
				/>
			</div>
			<Field label="Room" id="req-room" name="room" bind:value={room} optional />
		{:else}
			<Field
				label="Event day"
				id="req-event"
				name="eventDate"
				type="date"
				bind:value={eventDate}
				hint="If it is for an event."
				optional
			/>
		{/if}
		<Field
			label="Pictures"
			id="req-files"
			hint="Up to {MAX_FILES} pictures, {Math.round(
				FILE_BYTES / 1_000_000
			)} MB each (JPEG, PNG or WebP). Location is removed."
			optional
		>
			{#snippet children(a)}
				<input
					class="input"
					type="file"
					name="files"
					accept="image/jpeg,image/png,image/webp"
					multiple
					{...a}
				/>
			{/snippet}
		</Field>
	</form>
	{#snippet footer()}
		<Button type="submit" form="request-form" disabled={busy}>
			{busy ? 'Sending...' : 'Send the request'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* One row a request: the words on the left at a reading measure, the stage and the one
	   action on the right. Under 640px the stage sits above the words. */
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--s-2) var(--s-5);
		align-items: start;
		padding: var(--s-4) var(--card-pad);
		border-top: 1px solid var(--ln);
	}
	.row:first-child {
		border-top: 0;
	}
	.main {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		max-width: 72ch;
	}
	.side {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: var(--s-2);
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.next {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.meta,
	.stage,
	.details,
	.answer,
	.files {
		margin: 0;
	}
	.meta,
	.details {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.answer {
		margin-top: var(--s-1);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.lbl {
		display: block;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.details {
		white-space: pre-line;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.files {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4);
		font-size: var(--t-sm);
	}
	/* The empty state takes the panel, not a strip at its top (DESIGN.md "Short pages"). */
	.empty {
		display: grid;
		place-items: center;
		min-height: 50dvh;
	}
	@media (max-width: 639.98px) {
		.row {
			grid-template-columns: minmax(0, 1fr);
		}
		.side {
			order: -1;
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
		}
	}
</style>
