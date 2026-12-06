<script lang="ts">
	// The sermon clip a post was made from (docs/REFERENCE.md "Social desk"): the time range, the line that
	// hooks, "Open at 12:34" on the sermon and the preacher's OK as a lamp with a word (neutral
	// while waiting, never red). Whoever may give the OK also gets Give OK or Take back.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, StatusMark } from '#lib/components/ui/index.js';
	import {
		canJump,
		formatTime,
		lengthWords,
		linkAt,
		okLamp,
		rangeWords
	} from '#lib/social-clips.js';

	let {
		clip,
		canApprove,
		busy,
		run
	}: {
		clip: {
			start: number;
			end: number;
			hook: string;
			note: string;
			by: string;
			ok: boolean;
			okBy: string | null;
			link: string | null;
		};
		canApprove: boolean;
		busy: boolean;
		run: SubmitFunction;
	} = $props();

	const lamp = $derived(okLamp(clip.ok));
</script>

<Card title="From the sermon" titleId="sp-clip" sem="social" level={2}>
	<div class="body">
		<p class="hook">{clip.hook}</p>
		<p class="meta">
			{rangeWords(clip.start, clip.end)} ({lengthWords(clip.end - clip.start)}). Marked by {clip.by}.
		</p>
		{#if clip.note}<p class="meta">{clip.note}</p>{/if}
		<p class="meta">
			<StatusMark tone={lamp.tone}>{lamp.words}</StatusMark>
			{#if clip.ok && clip.okBy}<span>OK from {clip.okBy}.</span>{/if}
		</p>
		{#if !clip.ok}
			<p class="meta">This post can be made, but it cannot be ready until the preacher says OK.</p>
		{/if}
		<div class="acts">
			{#if clip.link}
				<Button variant="secondary" icon="play" href={linkAt(clip.link, clip.start)}>
					{canJump(clip.link) ? `Open at ${formatTime(clip.start)}` : 'Open the sermon'}
				</Button>
			{/if}
			{#if canApprove}
				<form method="POST" action={clip.ok ? '?/takeBackOk' : '?/giveOk'} use:enhance={run}>
					<Button
						type="submit"
						{busy}
						variant={clip.ok ? 'quiet' : 'primary'}
						icon={clip.ok ? undefined : 'check'}
					>
						{clip.ok ? 'Take back the OK' : "Give the preacher's OK"}
					</Button>
				</form>
			{/if}
		</div>
	</div>
</Card>

<style>
	.body {
		display: grid;
		gap: var(--s-2);
	}
	.body p {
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
	.acts {
		display: grid;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.acts form {
		margin: 0;
	}
</style>
