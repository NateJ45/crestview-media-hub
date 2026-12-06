<script lang="ts">
	// The week's sermon and its clip marks (docs/REFERENCE.md "Social desk", docs/SOCIAL-PLAN.md step 2).
	// A headed card: the sermon's title, a figure ("3 marked, 1 OK'd") and "Mark a clip" in the
	// header. Under it one line for the link ("Open the sermon", "Change the link"), then the
	// marks as hairline rows, like comments on a video: a timecode chip that opens the sermon at
	// that moment, the line that hooks, its length and who marked it (first name), the OK lamp
	// (a word, neutral while waiting, never red), then ONE main button ("Make a post", or "Open
	// the post" once there is one), "Give OK" for whoever may give the preacher's OK, and a menu
	// for the rest (take back the OK, remove). Everything is a button: nothing needs a drag.
	// Nothing here emails or posts anything.
	import { keepQuery } from '#lib/keep-query.js';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import Icon from '../Icon.svelte';
	import { Button, Card, EmptyState, Field, Hidden, Menu, Sheet, StatusMark } from '../ui/index.js';
	import Notice from '../content/Notice.svelte';
	import {
		CLIP_HINT,
		canJump,
		formatTime,
		lengthWords,
		linkAt,
		okLamp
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
		message = null,
		class: extra = ''
	}: {
		week: string;
		sermon: { link: string; title: string; by: string } | null;
		clips: Clip[];
		canApprove: boolean;
		canManage: boolean;
		sermonMessage?: string | null;
		clipMessage?: string | null;
		message?: string | null;
		/** Grid spans from the page ("s-8"). */
		class?: string;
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

	const okd = $derived(clips.filter((c) => c.ok).length);
	const figure = $derived(clips.length ? `${clips.length} marked, ${okd} OK'd` : undefined);

	const openSermon = () => {
		link = sermon?.link ?? '';
		sermonTitle = sermon?.title ?? '';
		editingSermon = true;
	};
	const submit = (id: string) =>
		(document.getElementById(id) as HTMLFormElement | null)?.requestSubmit();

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

<Card
	title={sermon?.title || "This week's sermon"}
	titleId="sermon-title"
	sem="social"
	level={2}
	{figure}
	pad="flush"
	class={extra}
>
	{#snippet action()}
		<Button size="sm" icon="plus" variant="secondary" onclick={() => (marking = true)}>
			Mark a clip
		</Button>
	{/snippet}
	<div class="src">
		{#if sermon}
			<Button size="sm" variant="quiet" icon="external" href={sermon.link}>Open the sermon</Button>
			<Button size="sm" variant="quiet" icon="edit" onclick={openSermon}>Change the link</Button>
		{:else}
			<Button size="sm" variant="secondary" icon="link" onclick={openSermon}>
				Add the sermon link
			</Button>
		{/if}
	</div>
	{#if message}<div class="pad"><Notice bad>{message}</Notice></div>{/if}

	{#if clips.length}
		<ul class="clips" aria-label="Clip marks">
			{#each clips as c (c.id)}
				{@const lamp = okLamp(c.ok)}
				{@const extras = [
					...(canApprove && c.ok
						? [{ label: 'Take back the OK', onselect: () => submit(`ok-${c.id}`) }]
						: []),
					...(c.mine || canManage
						? [
								{
									label: 'Remove this mark',
									icon: 'archive' as const,
									danger: true,
									onselect: () => submit(`rm-${c.id}`)
								}
							]
						: [])
				]}
				<li class="clip">
					{#if sermon}
						<a
							class="tc"
							href={linkAt(sermon.link, c.start)}
							title={canJump(sermon.link)
								? `Open the sermon at ${formatTime(c.start)}`
								: 'Open the sermon'}
						>
							<Icon name="play" size={12} stroke={2.6} />{formatTime(c.start)}
							<span class="visually-hidden">: open the sermon here</span>
						</a>
					{:else}
						<span class="tc still"><Icon name="clock" size={12} />{formatTime(c.start)}</span>
					{/if}
					<div class="what">
						<p class="hook">{c.hook}</p>
						<p class="meta">
							To {formatTime(c.end)}, {lengthWords(c.end - c.start)}. Marked by {c.by}.
							{#if c.note}<span class="note">{c.note}</span>{/if}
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
							<form
								method="POST"
								action={keepQuery(page.url, 'clipToPost')}
								use:enhance={run(`post-${c.id}`)}
							>
								<Hidden fields={{ id: c.id }} />
								<Button type="submit" size="sm" icon="plus" busy={busy === `post-${c.id}`}>
									Make a post<span class="visually-hidden">: {c.hook}</span>
								</Button>
							</form>
						{/if}
						{#if canApprove}
							<form
								id="ok-{c.id}"
								class:ghost={c.ok}
								method="POST"
								action={keepQuery(page.url, c.ok ? 'takeBackOk' : 'giveOk')}
								use:enhance={run(`ok-${c.id}`)}
							>
								<Hidden fields={{ id: c.id }} />
								{#if !c.ok}
									<Button
										type="submit"
										size="sm"
										variant="secondary"
										icon="check"
										busy={busy === `ok-${c.id}`}
									>
										Give OK<span class="visually-hidden">: {c.hook}</span>
									</Button>
								{/if}
							</form>
						{/if}
						{#if c.mine || canManage}
							<form
								class="ghost"
								id="rm-{c.id}"
								method="POST"
								action={keepQuery(page.url, 'removeClip')}
								use:enhance={run(`rm-${c.id}`)}
							>
								<Hidden fields={{ id: c.id }} />
							</form>
						{/if}
						{#if extras.length}
							<Menu icon="more" label="More for this mark: {c.hook}" items={extras} align="end" />
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{:else}
		<div class="pad">
			<EmptyState compact title="No clips marked yet" icon="play">
				Watch the sermon and mark the moments that would work as a short clip.
			</EmptyState>
		</div>
	{/if}
	<p class="hint">{CLIP_HINT} A clip needs the preacher's OK before its post can be ready.</p>
</Card>

<Sheet bind:open={editingSermon} title={sermon ? 'Change the sermon link' : 'Add the sermon link'}>
	<form
		method="POST"
		action={keepQuery(page.url, 'setSermon')}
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
		<Button type="submit" busy={busy === 'sermon'} icon="check" full>Save the link</Button>
	</form>
</Sheet>

<Sheet bind:open={marking} title="Mark a clip">
	<form
		method="POST"
		action={keepQuery(page.url, 'addClip')}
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
		<Button type="submit" busy={busy === 'clip'} icon="plus" full>Mark the clip</Button>
	</form>
</Sheet>

<style>
	.src {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		padding: var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.pad {
		padding: var(--s-3) var(--s-4);
	}
	.clips {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.clip {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-2) var(--s-3);
		align-items: start;
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.tc {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		background: var(--a-pinkbg);
		color: var(--a-pink);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-bold);
		text-decoration: none;
	}
	.tc:hover {
		text-decoration: underline;
	}
	.tc:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tc.still {
		background: var(--sf2);
		color: var(--ink2);
	}
	.what {
		min-width: 0;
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
	.note {
		display: block;
		color: var(--ink);
	}
	.lamp {
		margin-top: var(--s-1) !important;
	}
	.acts {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.acts form {
		margin: 0;
	}
	.acts form.ghost {
		display: none;
	}
	.hint {
		margin: 0;
		padding: var(--s-3) var(--s-4);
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
			grid-template-columns: auto minmax(0, 1fr) auto;
			align-items: center;
		}
		.acts {
			grid-column: 3;
			justify-content: flex-end;
		}
	}
</style>
