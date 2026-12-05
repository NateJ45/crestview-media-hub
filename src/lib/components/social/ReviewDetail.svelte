<script lang="ts">
	// One video review (docs/REFERENCE.md "Video review", DESIGN.md "Video review"). Wide screens: the player
	// beside the comments. Phone: the player, then the comments under it. Comments are plain text.
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/content/Notice.svelte';
	import ReviewPlayer from '#lib/components/social/ReviewPlayer.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import { Badge, BackLink, Button, Card, Field, PageHeader } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { shortDay } from '#lib/search/dates.js';
	import {
		DECISION_CHIP,
		DECISION_WORDS,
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

	const threads = $derived(threadsOf(data.comments));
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

	function commentHere() {
		player?.pause();
		atText = timecode(currentMs);
		composer?.focus();
		composer?.scrollIntoView({ block: 'nearest' });
	}
	function seekTo(id: string, ms: number | null) {
		activeId = id;
		if (ms !== null) player?.seek(ms);
	}
	const run =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
		};
	const posted =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			body = '';
			endText = '';
			reply = '';
			replyTo = null;
		};
</script>

<svelte:head><title>{data.review.title} · Reviews · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title={data.review.title}
		lede={data.review.note || 'Watch it through, and comment on the moment you mean.'}
		back={{ href: '/my/social/reviews', label: 'All reviews' }}
	/>

	<SocialTabs current="/my/social/reviews" canManage={data.canApprove} />

	{#if message}<Notice>{message}</Notice>{/if}

	<nav class="versions" aria-label="Versions">
		{#each data.review.versions as v (v.id)}
			<a
				href="?v={v.n}"
				class="v"
				class:current={v.id === data.version.id}
				aria-current={v.id === data.version.id ? 'page' : undefined}
			>
				Version {v.n}
				<Badge tone={tone[v.decision]}>{DECISION_CHIP[v.decision]}</Badge>
			</a>
		{/each}
	</nav>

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
				/>
			{:else}
				<Notice>This version's video is no longer in the library.</Notice>
			{/if}

			<Card title="Where it stands" level={2} sem="social-reviews">
				<p class="stand">
					<strong>{DECISION_WORDS[data.version.decision]}</strong>
					{#if data.version.decidedBy}
						<span class="quiet">Marked by {data.version.decidedBy}</span>
					{/if}
				</p>
				<p class="quiet">
					Added {shortDay(data.version.createdAt.slice(0, 10))}{data.version.note
						? `: ${data.version.note}`
						: ''}
				</p>
				{#if data.canApprove && data.isLatest}
					<div class="acts">
						<form method="POST" action="?/decide" use:enhance={run}>
							<input type="hidden" name="version" value={data.version.id} />
							<Button
								type="submit"
								name="to"
								value="approved"
								disabled={data.version.decision === 'approved'}
							>
								Approve
							</Button>
							<Button
								type="submit"
								name="to"
								value="changes"
								variant="secondary"
								disabled={data.version.decision === 'changes'}
							>
								Needs changes
							</Button>
							{#if data.version.decision !== 'pending'}
								<Button type="submit" name="to" value="pending" variant="quiet">
									Take it back
								</Button>
							{/if}
						</form>
					</div>
				{:else if data.canApprove}
					<p class="quiet">Only the newest version can be marked.</p>
				{/if}
			</Card>
		</div>

		<div class="talk">
			<Card title="Comments" level={2} sem="social-reviews">
				<form method="POST" action="?/comment" use:enhance={posted} class="composer">
					<input type="hidden" name="version" value={data.version.id} />
					<input type="hidden" name="at" value={atMs ?? ''} />
					<input type="hidden" name="end" value={endMs ?? ''} />
					<Field label="Add a comment" id="rc-body" max={1000}>
						{#snippet children(a)}
							<textarea
								class="input"
								name="body"
								rows="3"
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
						<button type="button" class="link" onclick={() => (atText = timecode(currentMs))}>
							Pin to {timecode(currentMs)}
						</button>
						{#if atMs !== null}
							<button type="button" class="link" onclick={() => (endText = timecode(currentMs))}>
								End here
							</button>
							<button
								type="button"
								class="link"
								onclick={() => {
									atText = '';
									endText = '';
								}}
							>
								Whole video
							</button>
						{/if}
					</div>
					<details class="typed">
						<summary>Type the time</summary>
						<div class="times">
							<Field
								label="At (m:ss)"
								id="rc-at"
								bind:value={atText}
								hint="Blank for the whole video."
							/>
							<Field label="To (optional)" id="rc-end" bind:value={endText} />
						</div>
					</details>
					{#if timeBad}<p class="quiet" role="status">
							Check the times: m:ss, with the end after the start.
						</p>{/if}
					<Button type="submit" disabled={timeBad || body.trim() === ''}>Post comment</Button>
				</form>

				<div class="filter" role="group" aria-label="Which comments">
					<button
						type="button"
						aria-pressed={showFilter === 'all'}
						onclick={() => (showFilter = 'all')}
					>
						All ({threads.length})
					</button>
					<button
						type="button"
						aria-pressed={showFilter === 'open'}
						onclick={() => (showFilter = 'open')}
					>
						Open ({threads.filter((t) => !t.top.resolved).length})
					</button>
				</div>

				{#if shown.length === 0}
					<p class="quiet">
						{threads.length === 0
							? 'No comments yet. Press C to comment at the playhead.'
							: 'Everything is resolved.'}
					</p>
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
								{#if t.top.atMs !== null}
									<button type="button" class="tc" onclick={() => seekTo(t.top.id, t.top.atMs)}>
										{timecode(t.top.atMs)}{t.top.endMs !== null
											? ` to ${timecode(t.top.endMs)}`
											: ''}
									</button>
								{:else}
									<span class="tc plain">Whole video</span>
								{/if}
								<strong>{t.top.who}</strong>
								{#if t.top.resolved}<Badge tone="ok">Resolved</Badge>{/if}
							</div>
							<p class="body">{t.top.body}</p>
							{#each t.replies as r (r.id)}
								<div class="reply">
									<p class="head"><strong>{r.who}</strong></p>
									<p class="body">{r.body}</p>
									{#if r.mine || data.canApprove}
										<form method="POST" action="?/retract" use:enhance={run}>
											<input type="hidden" name="comment" value={r.id} />
											<button class="link" type="submit">Take back</button>
										</form>
									{/if}
								</div>
							{/each}
							<div class="acts-row">
								<form method="POST" action="?/resolve" use:enhance={run}>
									<input type="hidden" name="comment" value={t.top.id} />
									<input type="hidden" name="to" value={t.top.resolved ? 'open' : 'resolved'} />
									<button class="link" type="submit">
										{t.top.resolved ? 'Reopen' : 'Resolve'}
									</button>
								</form>
								<button
									class="link"
									type="button"
									onclick={() => (replyTo = replyTo === t.top.id ? null : t.top.id)}
								>
									Reply
								</button>
								{#if t.top.mine || data.canApprove}
									<form method="POST" action="?/retract" use:enhance={run}>
										<input type="hidden" name="comment" value={t.top.id} />
										<button class="link" type="submit">Take back</button>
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
									<Button type="submit" size="sm" disabled={reply.trim() === ''}>Reply</Button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			</Card>

			<Card title="Another version" level={2} sem="social-reviews">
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
					<Button type="submit" variant="secondary">
						Add version {data.review.versions.length + 1}
					</Button>
				</form>
				{#if data.canApprove}
					<form method="POST" action="?/archive" use:enhance={run}>
						<Button type="submit" variant="quiet">Put this review away</Button>
					</form>
				{/if}
			</Card>
		</div>
	</div>
</div>

<style>
	.versions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.v {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--ctl);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		color: var(--ink);
		text-decoration: none;
		background: var(--sf);
	}
	.v.current {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.layout {
		display: grid;
		gap: var(--gutter);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.layout {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
	}
	.watch,
	.talk {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.stand {
		margin: 0 0 var(--s-2);
		display: grid;
		gap: var(--s-h);
	}
	.quiet {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.acts form {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
	}
	.composer,
	.replyform,
	.newv {
		display: grid;
		gap: var(--s-3);
		margin-bottom: var(--s-3);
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
		gap: var(--s-1) var(--s-3);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		min-height: var(--ctl);
		padding: 0 var(--s-3);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-semi);
	}
	.chip.whole {
		background: var(--sf2);
		color: var(--ink2);
	}
	.typed {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.typed summary {
		cursor: pointer;
		min-height: var(--ctl);
		display: flex;
		align-items: center;
	}
	.typed .times {
		margin-top: var(--s-2);
	}
	.filter {
		display: flex;
		gap: var(--s-2);
		margin: var(--s-3) 0;
	}
	.filter button {
		min-height: var(--ctl);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.filter button[aria-pressed='true'] {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.threads {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.thread {
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
	}
	.thread.now {
		border-color: var(--acc);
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
	.tc {
		min-height: var(--ctl);
		padding: 0 var(--s-2);
		border: 1px solid var(--ln);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	.tc.plain {
		display: inline-flex;
		align-items: center;
		cursor: default;
		border-style: dashed;
	}
	.body {
		margin: var(--s-2) 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.reply {
		margin: var(--s-2) 0 0 var(--s-3);
		padding-left: var(--s-3);
		border-left: 2px solid var(--ln);
	}
	.acts-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.acts-row form,
	.reply form {
		margin: 0;
	}
	.link {
		min-height: var(--ctl);
		padding: 0;
		border: 0;
		background: none;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		text-decoration: underline;
		cursor: pointer;
	}
</style>
