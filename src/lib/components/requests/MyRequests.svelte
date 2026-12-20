<script lang="ts">
	// "Your requests": ask the Media Team for work and follow each request's stage in words.
	// Used by /my/requests (the team page, and inside RequestsBoard for leaders), so the form is
	// written once. A new request can be taken back until a leader has looked at it; after that
	// the stage and the leader's note are all there is. States are calm: nothing here is red, and
	// nothing emails anyone (a delivered request shows in For you).
	// The list (DESIGN.md "Media requests"): requests in hand first, finished ones under their own
	// heading. Each row shows where it is on the four steps in words (a track, the accent for the
	// steps behind it: never red or green), the leader's note, and the details behind "Show more".
	// `rail` (the team page) puts "Ask for" beside the list from 1024px: one row a kind of work,
	// each opening the form with that kind already picked. A row's menu holds only what the row
	// offers: take it back, open a picture.
	import { applyAction, deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { clearDraft, keepDraft } from '#lib/form-draft.js';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		ListRow,
		SectionHeader,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import Clamp from '#lib/components/ui/Clamp.svelte';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		FILE_BYTES,
		KIND_HINTS,
		KIND_WORDS,
		MAX_FILES,
		REQUEST_KINDS,
		STAGE_GIVEN_WORDS,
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
		/** "Given to me" rows: the asker's first name. */
		from?: string;
	};
	let {
		mine,
		given = [],
		form,
		open = $bindable(false),
		showList = true,
		rail = false
	}: {
		/** The team page: "Ask for" sits beside the list from 1024px. */
		rail?: boolean;
		/** The page header's "Ask for something" opens the sheet (`open`); the board view has no
		 *  list here. */
		showList?: boolean;
		mine: Mine[];
		/** Requests a leader gave to this person (/my/requests only), listed first. */
		given?: Mine[];
		form?: { message?: string; values?: Record<string, string> } | null;
		open?: boolean;
	} = $props();

	let busy = $state(false);
	let kind = $state<string>('graphic');
	let title = $state('');
	let details = $state('');
	let due = $state('');
	let eventDate = $state('');
	// Neither date may be one that has gone (the phone's own day).
	const today = new Date().toLocaleDateString('en-CA');
	let eventTime = $state('');
	let room = $state('');
	const isEvent = $derived(kind === 'photos' || kind === 'av');
	const kinds = REQUEST_KINDS.map((k) => ({ value: k, label: KIND_WORDS[k] }));
	// The four steps a request takes; "Not this time" leaves the track and is said in a chip.
	const STEPS: RequestStage[] = ['new', 'accepted', 'doing', 'delivered'];
	const inHand = $derived(mine.filter((r) => r.stage !== 'delivered' && r.stage !== 'declined'));
	const finished = $derived(mine.filter((r) => r.stage === 'delivered' || r.stage === 'declined'));
	// Given to me counts only the ones still to do; a finished one stays in the list.
	const givenOpen = $derived(
		given.filter((r) => r.stage !== 'delivered' && r.stage !== 'declined').length
	);

	async function withdraw(id: string) {
		busy = true;
		const body = new FormData();
		body.set('id', id);
		const res = await fetch('?/withdraw', {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const result = deserialize(await res.text());
		busy = false;
		if (result.type === 'success') {
			await invalidateAll();
			toast.show({ message: 'Taken back.', tone: 'ok' });
		} else if (result.type === 'failure')
			toast.show({ message: String(result.data?.message ?? 'That did not work.') });
		else await applyAction(result);
	}

	/** The row's menu: only what the row itself offers. With nothing to offer, the browser's own. */
	const rowMenu = (r: Mine) =>
		r.canWithdraw || r.files.length
			? {
					label: r.title,
					groups: [
						[
							r.canWithdraw && {
								label: 'Take it back',
								icon: 'arrow-left' as const,
								onselect: () => withdraw(r.id)
							}
						],
						r.files.map((f) => ({
							label: `Open ${f.name}`,
							icon: 'image' as const,
							href: `/requests-file/${f.id}`
						}))
					]
				}
			: null;
	const ask = (k: RequestKind) => {
		kind = k;
		open = true;
	};
	const reset = () => {
		kind = 'graphic';
		title = details = due = eventDate = eventTime = room = '';
	};
</script>

{#snippet rows(list: Mine[], label: string, toDo = false)}
	<Card as="div" pad="flush">
		<ul class="list" aria-label={label}>
			{#each list as r (r.id)}
				{@const at = STEPS.indexOf(r.stage)}
				<li class="row" use:contextMenu={() => rowMenu(r)}>
					<div class="head">
						<h3>{r.title}</h3>
						<p class="meta">
							{[
								KIND_WORDS[r.kind],
								r.from ? `From ${r.from}` : '',
								r.event ? `Event: ${r.event}` : '',
								r.due,
								`Asked ${r.asked}`
							]
								.filter(Boolean)
								.join(' · ')}
						</p>
					</div>
					<div class="side">
						{#if at < 0}<StatusChip label={STAGE_WORDS[r.stage]} />{/if}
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
					<div class="main">
						{#if at >= 0}
							<ol
								class="track"
								aria-label="Step {at + 1} of {STEPS.length}: {STAGE_WORDS[r.stage]}"
							>
								{#each STEPS as st, i (st)}
									<li class:done={i < at} class:now={i === at} aria-hidden="true">
										<span class="bar"></span>
										<span class="w">{STAGE_WORDS[st]}</span>
									</li>
								{/each}
							</ol>
						{/if}
						<p class="stage">
							{toDo ? STAGE_GIVEN_WORDS[r.stage] : STAGE_REQUESTER_WORDS[r.stage]}
						</p>
						{#if r.answer}
							<p class="answer"><span class="lbl">From a leader</span>{r.answer}</p>
						{/if}
						{#if r.details}
							<div class="details"><Clamp lines={2}>{r.details}</Clamp></div>
						{/if}
						{#if r.files.length}
							<p class="files">
								{#each r.files as f (f.id)}
									<a href="/requests-file/{f.id}" target="_blank" rel="noopener">{f.name}</a>
								{/each}
							</p>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</Card>
{/snippet}

{#snippet list()}
	{#if mine.length || given.length}
		<div class="groups">
			{#if given.length}
				<section class="group" id="given">
					<SectionHeader title="Given to me" count={givenOpen} />
					{@render rows(given, 'Requests a leader gave you', true)}
				</section>
			{/if}
			{#if inHand.length}
				<section class="group">
					<SectionHeader title="In hand" count={inHand.length} />
					{@render rows(inHand, 'Your requests in hand')}
				</section>
			{/if}
			{#if finished.length}
				<section class="group">
					<SectionHeader title="Finished" count={finished.length} />
					{@render rows(finished, 'Your finished requests')}
				</section>
			{/if}
		</div>
	{:else}
		<div class="empty">
			<EmptyState title="No requests yet" icon="mail" art="tray">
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
{/snippet}

{#if !showList}
	<!-- the board page lists the requests -->
{:else if rail}
	<div class="col-rail">
		{@render list()}
		<aside class="rail from-1024" aria-label="Ask for">
			<SectionHeader title="Ask for" />
			<ul class="ui-list kinds">
				{#each REQUEST_KINDS as k (k)}
					<ListRow
						title={KIND_WORDS[k]}
						meta={KIND_HINTS[k]}
						metaLines={2}
						onclick={() => ask(k)}
					/>
				{/each}
			</ul>
			<p class="next">
				A leader sees your request on the Media Team's board and moves it along. You can take it
				back until a leader opens it. Nothing is emailed: a finished request shows in For you.
			</p>
		</aside>
	</div>
{:else}
	{@render list()}
{/if}

<Sheet bind:open title="Ask the Media Team">
	<form
		id="request-form"
		method="POST"
		action="?/send"
		enctype="multipart/form-data"
		class="stack"
		use:keepDraft={{ name: 'request', owner: page.data.draftOwner }}
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') {
					clearDraft(page.data.draftOwner, 'request');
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
		<Field
			label="Needed by"
			id="req-due"
			name="due"
			type="date"
			min={today}
			bind:value={due}
			optional
		/>
		{#if isEvent}
			<div class="form-row">
				<Field
					label="Event day"
					id="req-event"
					name="eventDate"
					type="date"
					min={today}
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
				min={today}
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
	.groups,
	.group {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.groups {
		gap: var(--s-6);
		align-content: start;
	}
	/* One row a request: the title and its facts, the one action at the right, then the track
	   and the words at a reading measure. */
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--s-3) var(--s-5);
		align-items: start;
		padding: var(--s-4) var(--card-pad);
		border-top: 1px solid var(--ln);
	}
	.row:first-child {
		border-top: 0;
	}
	.head {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.main {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--s-2);
		min-width: 0;
		max-width: var(--measure-wide);
	}
	.side {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	/* Four steps in words. The steps behind and the one it is on wear the accent; the word of
	   the current step is bold, so the place never rests on colour. */
	.track {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--s-1);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.track li {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.bar {
		height: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--ln);
		transition: background var(--dur-2) var(--ease-out);
	}
	.track .done .bar,
	.track .now .bar {
		background: var(--acc);
	}
	.track .now {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.w {
		/* A stage word wraps at its space rather than being cut ("In progress" at 320 and Large). */
		overflow-wrap: break-word;
		line-height: var(--lh-snug);
	}
	.kinds {
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		overflow: clip;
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
</style>
