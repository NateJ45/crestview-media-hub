<script lang="ts">
	// The week's sermon and its clip marks (docs/REFERENCE.md "Social desk", docs/SOCIAL-PLAN.md step 2).
	// The panel: the sermon link and title (set or change in a sheet), "Open the sermon", then
	// one row per mark: the line that hooks, the time range, who marked it (first name), the OK
	// lamp (a word, neutral while waiting, never red), "Make a post" (or "Open the post" once
	// there is one), "Open at 12:34" and Remove. "Mark a clip" opens a sheet. Whoever may give
	// the preacher's OK also gets Give OK and Take back. Everything is a button: nothing needs a
	// drag. Nothing here emails or posts anything.
	import { enhance } from '$app/forms';
	import { Button, Card, EmptyState, Field, Hidden, Sheet, StatusMark } from '../ui/index.js';
	import Notice from '../content/Notice.svelte';
	import {
		CLIP_HINT,
		canJump,
		formatTime,
		lengthWords,
		linkAt,
		okLamp,
		rangeWords
	} from '#lib/social-clips.js';

	interface Clip {
		id: string;
		start: number;
		end: number;
		hook: string;
		note: string;
		by: string;
		mine: boolean;
		ok: boolean;
		post: { id: string; state: string } | null;
	}

	let {
		week,
		sermon,
		clips,
		canApprove,
		canManage,
		sermonMessage = null,
		clipMessage = null,
		message = null
	}: {
		week: string;
		sermon: { link: string; title: string; by: string } | null;
		clips: Clip[];
		canApprove: boolean;
		canManage: boolean;
		sermonMessage?: string | null;
		clipMessage?: string | null;
		message?: string | null;
	} = $props();

	let editingSermon = $state(false);
	let marking = $state(false);
	let link = $state('');
	let sermonTitle = $state('');
	let start = $state('');
	let end = $state('');
	let hook = $state('');
	let note = $state('');
	let busy = $state('');

	const openSermon = () => {
		link = sermon?.link ?? '';
		sermonTitle = sermon?.title ?? '';
		editingSermon = true;
	};

	// One enhance for every button: `key` says which one is running, `done` runs on success.
	const run = (key: string, done?: () => void) => () => {
		busy = key;
		return async ({
			result,
			update
		}: {
			result: { type: string };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			await update({ reset: false });
			busy = '';
			if (result.type === 'success') done?.();
		};
	};
</script>

<Card title={sermon?.title || "This week's sermon"} titleId="sermon-title" sem="social" level={2}>
	<div class="stack">
		<div class="top">
			{#if sermon}
				<Button size="sm" variant="secondary" icon="external" href={sermon.link}>
					Open the sermon
				</Button>
				<Button size="sm" variant="quiet" icon="edit" onclick={openSermon}>Change the link</Button>
			{:else}
				<Button size="sm" variant="secondary" icon="link" onclick={openSermon}>
					Add the sermon link
				</Button>
			{/if}
		</div>
		{#if message}<Notice bad>{message}</Notice>{/if}

		{#if clips.length}
			<ul class="clips" aria-label="Clip marks">
				{#each clips as c (c.id)}
					{@const lamp = okLamp(c.ok)}
					<li class="clip">
						<div class="what">
							<p class="hook">{c.hook}</p>
							<p class="meta">
								{rangeWords(c.start, c.end)} ({lengthWords(c.end - c.start)}). Marked by {c.by}.
								{#if c.note}{c.note}{/if}
							</p>
							<p class="lamp"><StatusMark tone={lamp.tone}>{lamp.words}</StatusMark></p>
						</div>
						<div class="acts">
							{#if c.post}
								<Button
									size="sm"
									variant="secondary"
									icon="arrow-right"
									href="/my/social/{c.post.id}"
								>
									Open the post<span class="visually-hidden">: {c.hook}</span>
								</Button>
							{:else}
								<form method="POST" action="?/clipToPost" use:enhance={run(`post-${c.id}`)}>
									<Hidden fields={{ id: c.id }} />
									<Button size="sm" icon="plus" busy={busy === `post-${c.id}`}>
										Make a post<span class="visually-hidden">: {c.hook}</span>
									</Button>
								</form>
							{/if}
							{#if sermon}
								<Button size="sm" variant="quiet" icon="play" href={linkAt(sermon.link, c.start)}>
									{canJump(sermon.link) ? `Open at ${formatTime(c.start)}` : 'Open the sermon'}
									<span class="visually-hidden">: {c.hook}</span>
								</Button>
							{/if}
							{#if canApprove}
								<form
									method="POST"
									action={c.ok ? '?/takeBackOk' : '?/giveOk'}
									use:enhance={run(`ok-${c.id}`)}
								>
									<Hidden fields={{ id: c.id }} />
									<Button
										size="sm"
										variant={c.ok ? 'quiet' : 'secondary'}
										icon={c.ok ? undefined : 'check'}
										busy={busy === `ok-${c.id}`}
									>
										{c.ok ? 'Take back the OK' : 'Give OK'}<span class="visually-hidden">
											: {c.hook}
										</span>
									</Button>
								</form>
							{/if}
							{#if c.mine || canManage}
								<form method="POST" action="?/removeClip" use:enhance={run(`rm-${c.id}`)}>
									<Hidden fields={{ id: c.id }} />
									<Button size="sm" variant="quiet" icon="archive" busy={busy === `rm-${c.id}`}>
										Remove<span class="visually-hidden">: {c.hook}</span>
									</Button>
								</form>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<EmptyState compact title="No clips marked yet" icon="play">
				Watch the sermon and mark the moments that would work as a short clip.
			</EmptyState>
		{/if}

		<div class="foot">
			<Button size="sm" icon="plus" variant="secondary" onclick={() => (marking = true)}>
				Mark a clip
			</Button>
			<p class="hint">{CLIP_HINT} A clip needs the preacher's OK before its post can be ready.</p>
		</div>
	</div>
</Card>

<Sheet bind:open={editingSermon} title={sermon ? 'Change the sermon link' : 'Add the sermon link'}>
	<form
		method="POST"
		action="?/setSermon"
		class="stack"
		use:enhance={run('sermon', () => (editingSermon = false))}
	>
		<Hidden fields={{ week }} />
		{#if sermonMessage}<Notice bad>{sermonMessage}</Notice>{/if}
		<Field
			label="Link to the sermon"
			id="sermon-link"
			name="link"
			type="url"
			bind:value={link}
			max={500}
			hint="The recording on the church's stream, starting with https://. YouTube links open at the clip's time."
		/>
		<Field
			label="Title"
			id="sermon-name"
			name="title"
			bind:value={sermonTitle}
			max={120}
			optional
			hint="Shown above the marks."
		/>
		<Button busy={busy === 'sermon'} icon="check" full>Save the link</Button>
	</form>
</Sheet>

<Sheet bind:open={marking} title="Mark a clip">
	<form
		method="POST"
		action="?/addClip"
		class="stack"
		use:enhance={run('clip', () => {
			marking = false;
			start = end = hook = note = '';
		})}
	>
		<Hidden fields={{ week }} />
		{#if clipMessage}<Notice bad>{clipMessage}</Notice>{/if}
		<div class="times">
			<Field
				label="Starts at"
				id="clip-start"
				name="start"
				bind:value={start}
				hint="Like 12:34."
				inputmode="numeric"
			/>
			<Field
				label="Ends at"
				id="clip-end"
				name="end"
				bind:value={end}
				hint="Up to 3 minutes."
				inputmode="numeric"
			/>
		</div>
		<Field
			label="The line that hooks"
			id="clip-hook"
			name="hook"
			bind:value={hook}
			max={160}
			hint="The sentence that makes someone stop scrolling."
		/>
		<Field
			label="Note"
			id="clip-note"
			name="note"
			type="textarea"
			bind:value={note}
			max={300}
			optional
			hint="Anything the person making it should know."
		/>
		<Button busy={busy === 'clip'} icon="plus" full>Mark the clip</Button>
	</form>
</Sheet>

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.clips {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.clip {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.what p {
		margin: 0;
	}
	.hook {
		font-weight: var(--w-bold);
		overflow-wrap: anywhere;
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.lamp {
		margin-top: var(--s-1) !important;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.acts form {
		margin: 0;
	}
	.foot {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
	}
	.hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.times {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: var(--s-3);
	}
	@media (min-width: 720px) {
		.clip {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}
		.acts {
			justify-content: flex-end;
		}
	}
</style>
