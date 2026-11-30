<script lang="ts">
	// "Subscribe in your calendar": open the webcal:// link (the phone's calendar app asks to
	// subscribe) or copy the https link (Google Calendar: Other calendars, From URL). Your own
	// Sundays only; it updates itself. `onused` lets the Get set up card tick its step.
	import { Button } from '../ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { FeedLinks } from '#lib/server/calendar-feed.js';

	let {
		links,
		onused,
		manage = true,
		copy: showCopy = true
	}: { links: FeedLinks; onused?: () => void; manage?: boolean; copy?: boolean } = $props();

	async function copy() {
		try {
			await navigator.clipboard.writeText(links.https);
			toast.show({ message: 'Link copied. Paste it into your calendar app.', tone: 'ok' });
			onused?.();
		} catch {
			toast.show({ message: 'Could not copy. Press and hold the link to copy it.', tone: 'error' });
		}
	}
</script>

<div class="sub">
	<div class="btns">
		<Button href={links.webcal} icon="calendar" onclick={() => onused?.()}>
			Subscribe in your calendar
		</Button>
		{#if showCopy}<Button variant="secondary" icon="link" onclick={copy}>Copy link</Button>{/if}
	</div>
	<p class="hint">
		Your own Sundays, with your job and when to arrive. It updates by itself when the rota changes.
		{#if manage}<a href="/my/calendar">Help, or reset the link</a>{/if}
	</p>
</div>

<style>
	.sub {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
