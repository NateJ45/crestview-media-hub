<script lang="ts">
	// The picked notification: what it is, the words, its one-tap buttons and where to go.
	import { Badge, Button } from '../ui/index.js';
	import NoticeActions from './NoticeActions.svelte';
	import NoticeIcon from './NoticeIcon.svelte';
	import { kindMeta, noticeWhen, PRIORITY_WORDS, withFrom, type NoticeItem } from '#lib/notices.js';

	let { item }: { item: NoticeItem } = $props();
	const m = $derived(kindMeta(item.kind));
	const when = $derived(item.when ?? noticeWhen(item.at));
	const meeting = $derived(item.action?.type === 'rsvp' ? item.action.meeting : null);
	// A meeting has no page of its own: this is it.
	const own = $derived(item.href.startsWith('/my/for-you') ? null : item.href);
</script>

<div class="detail">
	<div class="head">
		<NoticeIcon kind={item.kind} size={48} />
		<div class="who">
			<p class="kind">{m.word}{when ? `, ${when}` : ''}</p>
			<h2>{item.title}</h2>
		</div>
	</div>
	<p class="chips">
		<Badge tone={item.priority === 'answer' ? 'warn' : 'info'}>
			{PRIORITY_WORDS[item.priority]}
		</Badge>
		{#if m.coordinator}<Badge>Leaders</Badge>{/if}
	</p>
	<p>{item.detail}</p>
	{#each item.lines ?? [] as line (line)}
		<p class="line">{line}</p>
	{/each}
	{#if item.action}
		<NoticeActions action={item.action} title={item.title} />
	{/if}
	<div class="more">
		{#if own && item.external}
			<Button href={own} variant="secondary" iconEnd="external">Open the form</Button>
		{:else if own}
			<Button href={withFrom(own)} variant="secondary" iconEnd="chevron">Open</Button>
		{/if}
		{#if meeting}
			<Button
				href="/my/for-you/meeting.ics?id={encodeURIComponent(meeting)}"
				variant="secondary"
				icon="calendar"
				download
				data-sveltekit-reload
			>
				Add to my calendar
			</Button>
		{/if}
	</div>
</div>

<style>
	.detail {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.head {
		display: flex;
		gap: var(--s-3);
		align-items: center;
	}
	.who {
		min-width: 0;
	}
	.kind {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	h2 {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		overflow-wrap: anywhere;
	}
	.chips,
	.more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.line {
		color: var(--ink2);
		max-width: 62ch;
	}
</style>
