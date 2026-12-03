<script lang="ts">
	// One notification in a list: the kind's icon, a one-line title, when, the kind in words
	// ("New" in words too, never colour alone), and either its one-tap buttons or a chevron.
	import Icon from '../Icon.svelte';
	import NoticeActions from './NoticeActions.svelte';
	import NoticeIcon from './NoticeIcon.svelte';
	import { kindMeta, noticeWhen, PRIORITY_WORDS, type NoticeItem } from '#lib/notices.js';

	let {
		item,
		href,
		selected = false,
		actions = true,
		detail = false,
		grouped = false
	}: {
		item: NoticeItem;
		href: string;
		selected?: boolean;
		/** Show the one-tap buttons on the row. */
		actions?: boolean;
		/** Show the second line. */
		detail?: boolean;
		/** Under a priority heading already: do not say it again on the row. */
		grouped?: boolean;
	} = $props();

	const m = $derived(kindMeta(item.kind));
	const when = $derived(item.when ?? noticeWhen(item.at));
	const act = $derived(actions && item.action && item.priority === 'answer' ? item.action : null);
</script>

<div class="row" class:unread={item.unread} class:selected>
	<a
		{href}
		class="main"
		data-row-link
		data-sveltekit-reset="false"
		aria-current={selected ? 'true' : undefined}
	>
		<NoticeIcon kind={item.kind} />
		<span class="body">
			<span class="title" title={item.title}>{item.title}</span>
			{#if detail}<span class="detail">{item.detail}</span>{/if}
			<span class="meta">
				<span class="word">{m.word}</span>
				{#if item.priority === 'answer' && !grouped}<span class="need">
						{PRIORITY_WORDS.answer}
					</span>{/if}
				{#if item.unread}<span class="new">New</span>{/if}
				{#if m.coordinator}<span>Leaders</span>{/if}
				{#if when && !(detail && item.when)}<span>{when}</span>{/if}
			</span>
		</span>
		{#if !act}<span class="go" aria-hidden="true"><Icon name="chevron" size={18} /></span>{/if}
	</a>
	{#if act}
		<div class="quick" data-tour="notice-actions">
			<NoticeActions action={act} title={item.title} />
		</div>
	{/if}
</div>

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: var(--s-3);
		transition: background-color var(--dur-1) var(--press);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row.selected {
		background: var(--accbg);
		box-shadow: inset 3px 0 0 var(--acc);
	}
	.main {
		flex: 1 1 14rem;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-4);
		color: var(--ink);
		text-decoration: none;
	}
	.main:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.title {
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow: hidden;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow-wrap: anywhere;
	}
	.unread .title {
		font-weight: var(--w-bold);
	}
	.detail {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		column-gap: var(--s-3);
		color: var(--ink3);
		font-size: var(--t-xs);
	}
	.word {
		font-weight: var(--w-semi);
	}
	.need {
		color: var(--warn);
		font-weight: var(--w-bold);
	}
	.new {
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	.go {
		flex: none;
		color: var(--ink3);
	}
	/* The buttons sit at the row's end, and drop under the title when the room runs out. */
	.quick {
		flex: 0 0 auto;
		margin-left: auto;
		padding: 0 var(--s-4) var(--s-2);
	}
</style>
