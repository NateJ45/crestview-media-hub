<script lang="ts">
	import { churchDay } from '#lib/church-clock.js';
	// One video review (docs/REFERENCE.md "Video review", DESIGN.md "Video review"). A strip under the header
	// holds the versions and where the one on screen stands (with the leaders' buttons). From
	// 1024px the player sits left and the comments are a rail on the right that stays in view:
	// the thread scrolls and the composer is at its foot. Below that the comments follow the
	// player, and the composer is a sheet opened from the page's one docked bar ("Comment at
	// 0:12"). A comment's time is a chip that jumps the video there. Comments are plain text.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import Notice from '#lib/components/content/Notice.svelte';
	import ReviewPlayer from '#lib/components/social/ReviewPlayer.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import {
		ActionBar,
		Avatar,
		Button,
		Chip,
		ChipRow,
		ConfirmSheet,
		EmptyState,
		Field,
		PageHeader,
		Sheet,
		StatusChip,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { shortDay } from '#lib/search/dates.js';
	import {
		DECISION_CHIP,
		DECISION_WORDS,
		approvePrompt,
		currentThread,
		parseTimecode,
		threadsOf,
		timecode
	} from '#lib/video-review.js';
	import type { ActionData, PageData } from '../../../routes/(team)/my/social/reviews/[id]/$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const tone = { pending: 'neutral', approved: 'ok', changes: 'warn' } as const;

	let player = $state<ReturnType<typeof ReviewPlayer>>();
	let currentMs = $state(0);
	let activeId = $state<string | null>(null);
	let body = $state('');
	let atText = $state('');
	let endText = $state('');
	let replyTo = $state<string | null>(null);
	let reply = $state('');
	let composer = $state<HTMLTextAreaElement>();
	let showFilter = $state<'all' | 'open'>('all');
	// From 1024px the composer lives in the rail; below it, in a sheet.
	let wide = $state(false);
	let composing = $state(false);
	let adding = $state(false);
	let archiveForm = $state<HTMLFormElement>();

	onMount(() => {
		const mq = window.matchMedia('(min-width: 1024px)');
		const set = () => (wide = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});

	const threads = $derived(threadsOf(data.comments));
	const openCount = $derived(threads.filter((t) => !t.top.resolved).length);
	// Approve with open comments asks once (approvePrompt); a yes sends the same form.
	const ask = $derived(approvePrompt(openCount));
	let askApprove = $state(false);
	let decideForm = $state<HTMLFormElement>();
	let approving = false;
	function approveAnyway() {
		askApprove = false;
		const b = decideForm?.querySelector<HTMLButtonElement>('button[value="approved"]');
		if (b) decideForm?.requestSubmit(b);
	}
	const shown = $derived(showFilter === 'open' ? threads.filter((t) => !t.top.resolved) : threads);
	const now = $derived(currentThread(threads, currentMs));
	const marks = $derived(data.comments.filter((c) => !c.parentId));
	const atMs = $derived(atText.trim() === '' ? null : parseTimecode(atText));
	const endMs = $derived(endText.trim() === '' ? null : parseTimecode(endText));
	const timeBad = $derived(
		(atText.trim() !== '' && atMs === null) ||
			(endText.trim() !== '' && (endMs === null || atMs === null || endMs <= atMs))
	);
	const message = $derived(form && 'message' in form ? form.message : null);
	const status = $derived(
		[
			`Version ${data.version.n} of ${data.review.versions.length}`,
			`added ${shortDay(churchDay(data.version.createdAt))}`,
			data.version.decidedBy ? `marked by ${data.version.decidedBy}` : ''
		]
			.filter(Boolean)
			.join(' · ')
	);

	function commentHere() {
		player?.pause();
		atText = timecode(currentMs);
		if (wide) {
			composer?.focus();
			composer?.scrollIntoView({ block: 'nearest' });
		} else composing = true;
	}
	function seekTo(id: string, ms: number | null) {
		activeId = id;
		if (ms !== null) player?.seek(ms);
	}
	type Update = { update: (o?: { reset?: boolean }) => Promise<void> };
	const run =
		() =>
		async ({ update }: Update) => {
			await update({ reset: false });
			adding = false;
		};
	const posted =
		() =>
		async ({ update }: Update) => {
			await update({ reset: false });
			body = '';
			endText = '';
			reply = '';
			replyTo = null;
			composing = false;
		};
</script>

<svelte:head>
	<title>{data.review.title} · Reviews · Crestview Media &amp; Worship</title>
</svelte:head>

{#snippet composerForm()}
	<form method="POST" action="?/comment" use:enhance={posted} class="composer">
		<input type="hidden" name="version" value={data.version.id} />
		<input type="hidden" name="at" value={atMs ?? ''} />
		<input type="hidden" name="end" value={endMs ?? ''} />
		<Field label="Add a comment" id="rc-body" max={1000}>
			{#snippet children(a)}
				<textarea
					class="input"
					name="body"
					rows={wide ? 3 : 4}
					maxlength="1000"
					bind:value={body}
					bind:this={composer}
					{...a}></textarea>
			{/snippet}
		</Field>
		<div class="pin" role="group" aria-label="Where this comment goes">
			<span class="chip" class:whole={atMs === null}>
				{atMs === null
					? 'Whole video'
					: endMs === null
						? timecode(atMs)
						: `${timecode(atMs)} to ${timecode(endMs)}`}
			</span>
			<Button variant="quiet" size="sm" onclick={() => (atText = timecode(currentMs))}>
				Pin to {timecode(currentMs)}
			</Button>
			{#if atMs !== null}
				<Button variant="quiet" size="sm" onclick={() => (endText = timecode(currentMs))}>
					End here
				</Button>
				<Button
					variant="quiet"
					size="sm"
					onclick={() => {
						atText = '';
						endText = '';
					}}
				>
					Whole video
				</Button>
			{/if}
		</div>
		<details class="typed">
			<summary>Type the time</summary>
			<div class="times">
				<Field label="At (m:ss)" id="rc-at" bind:value={atText} hint="Blank for the whole video." />
				<Field label="To (optional)" id="rc-end" bind:value={endText} />
			</div>
		</details>
		{#if timeBad}
			<p class="quiet" role="status">Check the times: m:ss, with the end after the start.</p>
		{/if}
		<div class="send">
			<Button type="submit" icon="arrow-right" disabled={timeBad || body.trim() === ''}>
				Post comment
			</Button>
		</div>
	</form>
{/snippet}

<div class="page-wrap">
	<PageHeader
		title={data.review.title}
		lede={data.review.note || undefined}
		{status}
		back={{ href: '/my/social/reviews', label: 'All reviews' }}
		menu={[
			{ label: 'Add another version', icon: 'plus', onselect: () => (adding = true) },
			...(data.canApprove
				? [
						{
							label: 'Put this review away',
							danger: true,
							onselect: () => archiveForm?.requestSubmit()
						}
					]
				: [])
		]}
	>
		{#snippet meta()}
			<StatusChip
				label={DECISION_WORDS[data.version.decision]}
				tone={tone[data.version.decision]}
			/>
		{/snippet}
	</PageHeader>

	<SocialTabs current="/my/social/reviews" canManage={data.canApprove} />

	{#if message}<Notice>{message}</Notice>{/if}

	<div class="strip">
		<nav aria-label="Versions">
			<ViewMenu
				label="Version"
				options={data.review.versions.map((v) => ({
					value: String(v.n),
					label: `Version ${v.n} · ${DECISION_CHIP[v.decision]}`
				}))}
				value={String(data.version.n)}
				onpick={(v) => goto(`?v=${v}`, { replaceState: true })}
			/>
		</nav>
		{#if data.canApprove && data.isLatest}
			<form
				method="POST"
				action="?/decide"
				use:enhance={run}
				class="decide"
				bind:this={decideForm}
				onsubmit={(e) => {
					const by = (e.submitter as HTMLButtonElement | null)?.value;
					if (by === 'approved' && ask && !approving) {
						e.preventDefault();
						e.stopImmediatePropagation();
						askApprove = true;
					}
					approving = false;
				}}
			>
				<input type="hidden" name="version" value={data.version.id} />
				{#if data.version.decision !== 'pending'}
					<Button type="submit" name="to" value="pending" variant="quiet" size="sm">
						Take it back
					</Button>
				{/if}
				<Button
					type="submit"
					name="to"
					value="changes"
					variant="secondary"
					size="sm"
					disabled={data.version.decision === 'changes'}
				>
					Needs changes
				</Button>
				<Button
					type="submit"
					name="to"
					value="approved"
					size="sm"
					icon="check"
					disabled={data.version.decision === 'approved'}
				>
					Approve
				</Button>
			</form>
		{:else if data.canApprove}
			<p class="quiet">Only the newest version can be marked.</p>
		{/if}
	</div>

	<div class="layout">
		<div class="watch">
			{#if data.video}
				<ReviewPlayer
					bind:this={player}
					src={data.video.src}
					durationMs={data.video.durationMs}
					{marks}
					bind:currentMs
					{activeId}
					onmark={(id) => (activeId = id)}
					oncomment={commentHere}
					commentButton={wide}
				/>
			{:else}
				<Notice>This version's video is no longer in the library.</Notice>
			{/if}
			{#if data.version.note}
				<p class="vnote"><strong>What changed</strong> {data.version.note}</p>
			{/if}
		</div>

		<section class="rail" aria-labelledby="rv-comments">
			<header class="rhead">
				<h2 id="rv-comments">Comments</h2>
				<ChipRow kind="views" label="Which comments">
					<Chip
						label="All"
						count={threads.length}
						selected={showFilter === 'all'}
						onclick={() => (showFilter = 'all')}
					/>
					<Chip
						label="Open"
						count={openCount}
						selected={showFilter === 'open'}
						onclick={() => (showFilter = 'open')}
					/>
				</ChipRow>
			</header>

			<div class="scroll">
				{#if shown.length === 0}
					<EmptyState
						title={threads.length === 0 ? 'No comments yet' : 'Everything is resolved'}
						icon={threads.length === 0 ? 'chat' : 'check'}
						kind={threads.length === 0 ? 'first' : 'done'}
						compact
					>
						{threads.length === 0
							? 'Play the video, stop on the moment you mean and press Comment here (or the C key).'
							: 'Nothing is waiting on this version.'}
					</EmptyState>
				{/if}
				<ul class="threads">
					{#each shown as t (t.top.id)}
						<li
							in:rise={{ duration: 180 }}
							class="thread"
							class:now={t.top.id === now}
							class:on={t.top.id === activeId}
							class:done={t.top.resolved}
						>
							<div class="head">
								<Avatar name={t.top.who} size={32} />
								<strong class="who">{t.top.who}</strong>
								{#if t.top.resolved}<StatusChip label="Resolved" tone="ok" variant="text" />{/if}
								{#if t.top.atMs !== null}
									<button
										type="button"
										class="tc"
										aria-label={`Go to ${timecode(t.top.atMs)}`}
										onclick={() => seekTo(t.top.id, t.top.atMs)}
									>
										{timecode(t.top.atMs)}{t.top.endMs !== null
											? ` to ${timecode(t.top.endMs)}`
											: ''}
									</button>
								{:else}
									<span class="tc plain">Whole video</span>
								{/if}
							</div>
							<p class="body">{t.top.body}</p>
							{#each t.replies as r (r.id)}
								<div class="reply">
									<p class="head"><Avatar name={r.who} size={24} /><strong>{r.who}</strong></p>
									<p class="body">{r.body}</p>
									{#if r.mine || data.canApprove}
										<form method="POST" action="?/retract" use:enhance={run}>
											<input type="hidden" name="comment" value={r.id} />
											<Button type="submit" variant="quiet" size="sm">Take back</Button>
										</form>
									{/if}
								</div>
							{/each}
							<div class="acts-row">
								<form method="POST" action="?/resolve" use:enhance={run}>
									<input type="hidden" name="comment" value={t.top.id} />
									<input type="hidden" name="to" value={t.top.resolved ? 'open' : 'resolved'} />
									<Button type="submit" variant="quiet" size="sm">
										{t.top.resolved ? 'Reopen' : 'Resolve'}
									</Button>
								</form>
								<Button
									variant="quiet"
									size="sm"
									onclick={() => (replyTo = replyTo === t.top.id ? null : t.top.id)}
								>
									Reply
								</Button>
								{#if t.top.mine || data.canApprove}
									<form method="POST" action="?/retract" use:enhance={run}>
										<input type="hidden" name="comment" value={t.top.id} />
										<Button type="submit" variant="quiet" size="sm">Take back</Button>
									</form>
								{/if}
							</div>
							{#if replyTo === t.top.id}
								<form method="POST" action="?/comment" use:enhance={posted} class="replyform">
									<input type="hidden" name="version" value={data.version.id} />
									<input type="hidden" name="parent" value={t.top.id} />
									<Field
										label="Your reply"
										id="rr-{t.top.id}"
										type="textarea"
										name="body"
										bind:value={reply}
										max={1000}
										rows={2}
									/>
									<div>
										<Button type="submit" size="sm" disabled={reply.trim() === ''}>Reply</Button>
									</div>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			</div>

			{#if wide}
				<div class="foot">{@render composerForm()}</div>
			{/if}
		</section>
	</div>
</div>

{#if !wide}
	<Sheet bind:open={composing} title="Add a comment" subtitle={data.review.title}>
		{@render composerForm()}
	</Sheet>
	<ActionBar
		desktop="hide"
		primary={{ label: `Comment at ${timecode(currentMs)}`, icon: 'plus', onclick: commentHere }}
	/>
{/if}

<Sheet
	bind:open={adding}
	title={`Add version ${data.review.versions.length + 1}`}
	subtitle="A new cut of the same video. The comments on older versions stay with them."
	width="narrow"
>
	<form
		method="POST"
		action="?/version"
		enctype="multipart/form-data"
		use:enhance={run}
		class="newv"
	>
		<Field label="New cut (MP4, up to 20 MB)" id="rv-new">
			{#snippet children(a)}
				<input class="input" type="file" name="video" accept="video/mp4" required {...a} />
			{/snippet}
		</Field>
		<Field label="What changed?" id="rv-new-note" name="note" max={300} optional />
		<div>
			<Button type="submit">Add version {data.review.versions.length + 1}</Button>
		</div>
	</form>
</Sheet>

{#if data.canApprove && ask}
	<ConfirmSheet
		bind:open={askApprove}
		title={ask.title}
		body={ask.body}
		confirmLabel="Approve anyway"
		cancelLabel="Not yet"
		onconfirm={() => {
			approving = true;
			approveAnyway();
		}}
	/>
{/if}

{#if data.canApprove}
	<form method="POST" action="?/archive" use:enhance={run} bind:this={archiveForm} hidden></form>
{/if}

<style>
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-bottom: var(--s-3);
	}
	.strip nav {
		min-width: 0;
	}
	.decide {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: start;
	}
	.watch {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.vnote {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.vnote strong {
		color: var(--ink);
		margin-right: var(--s-2);
	}
	.rail {
		display: flex;
		flex-direction: column;
		min-width: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.rhead {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-3) var(--card-pad);
		border-bottom: var(--ring-w-1) solid var(--ln);
	}
	.rhead h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.scroll {
		padding: var(--s-2) var(--s-2);
		min-height: 0;
	}
	.foot {
		padding: var(--s-3) var(--card-pad) var(--card-pad);
		border-top: var(--ring-w-1) solid var(--ln);
		background: var(--sf);
	}
	/* From 1024px: the player takes the width and the comments are a rail that stays in view,
	   the thread scrolling inside it and the composer at its foot. */
	@media (min-width: 1024px) {
		.layout {
			grid-template-columns: minmax(0, 1fr) minmax(20rem, 26rem);
		}
		.rail {
			position: sticky;
			top: calc(var(--rail-top) + var(--s-3));
			max-height: calc(100dvh - var(--rail-top) - var(--s-6));
		}
		.scroll {
			flex: 1 1 auto;
			overflow-y: auto;
			overscroll-behavior: contain;
		}
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.composer,
	.replyform,
	.newv {
		display: grid;
		gap: var(--s-3);
	}
	.replyform {
		margin-top: var(--s-2);
	}
	.times {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--s-3);
	}
	.pin {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-family: var(--mono);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-semi);
	}
	.chip.whole {
		background: var(--sf2);
		color: var(--ink2);
		font-family: inherit;
	}
	.typed {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.typed summary {
		cursor: pointer;
		min-height: var(--tap);
		display: flex;
		align-items: center;
	}
	.typed .times {
		margin-top: var(--s-2);
	}
	.send {
		display: flex;
		justify-content: flex-end;
	}
	.threads {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	/* Rows with a hairline between them, not boxes in a box. The one the playhead is on gets a
	   bar at its left edge. */
	.thread {
		padding: var(--s-3);
		border-radius: var(--r-sm);
		border-inline-start: var(--ring-w-2) solid transparent;
	}
	.thread + .thread {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.thread.now {
		border-inline-start-color: var(--acc);
	}
	.thread.on {
		background: var(--accbg);
	}
	.thread.done {
		background: var(--sf2);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
	}
	.who {
		min-width: 0;
	}
	/* The time chip sits at the end of the head row, like a timestamp on a message. */
	.head .tc {
		margin-inline-start: auto;
	}
	/* The time chip: pressing it takes the video to that moment. */
	.tc {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h-sm);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-family: var(--mono);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	/* A 32px chip that still answers a 44px press. */
	.tc::after {
		content: '';
		position: absolute;
		inset: calc((var(--tap) - var(--btn-h-sm)) / -2) 0;
	}
	.tc:hover {
		box-shadow: var(--ring-acc);
	}
	.tc:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
		outline-offset: var(--ring-w-2);
	}
	.tc.plain {
		min-height: 0;
		padding: var(--s-h) var(--s-3);
		background: var(--sf2);
		color: var(--ink2);
		font-family: inherit;
		cursor: default;
		box-shadow: none;
	}
	.body {
		margin: var(--s-2) 0 var(--s-1) calc(var(--s-8) + var(--s-2));
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.reply {
		margin: var(--s-2) 0 0 calc(var(--s-8) + var(--s-2));
		padding-left: var(--s-3);
		border-left: var(--ring-w-2) solid var(--ln);
	}
	.reply .body {
		margin-left: calc(var(--s-6) + var(--s-2));
	}
	.acts-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
		/* The words of the first button line up with the comment text above it. */
		margin-left: calc(var(--s-8) - var(--s-3));
	}
	@media (max-width: 479.98px) {
		.acts-row {
			margin-left: calc(var(--s-3) * -1);
		}
	}
	.acts-row form,
	.reply form {
		margin: 0;
	}
</style>
