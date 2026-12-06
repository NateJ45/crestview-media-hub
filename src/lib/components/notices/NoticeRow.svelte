<script lang="ts">
	// One notification in a list: the kind's icon, a one-line title, when, the kind in words
	// ("New" in words too, never colour alone), and either its one-tap buttons or a chevron.
	// An unread row has a "More" button (keyboard and touch too, never hover only) whose menu
	// marks it read without opening it (`onread`). `held`: the row was just answered and shows
	// the answer in words with a tick for a few seconds before the list regroups.
	import Icon from '../Icon.svelte';
	import NoticeActions from './NoticeActions.svelte';
	import NoticeIcon from './NoticeIcon.svelte';
	import { Menu, StatusChip } from '../ui/index.js';
	import { contextMenu, linkMenu } from '../ui/context-menu.svelte.js';
	import { runAction } from './send.js';
	import {
		kindMeta,
		noticeWhen,
		PRIORITY_WORDS,
		type NoticeAction,
		type NoticeItem
	} from '#lib/notices.js';

	let {
		item,
		href,
		selected = false,
		actions = true,
		detail = false,
		grouped = false,
		held,
		onread,
		onanswered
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
		/** Just answered: these words stand where the buttons were. */
		held?: string;
		/** Mark this one read (the row menu). Without it the row has no menu. */
		onread?: () => void;
		onanswered?: (words: string) => void;
	} = $props();

	const m = $derived(kindMeta(item.kind));
	const when = $derived(item.when ?? noticeWhen(item.at));
	const act = $derived(
		!held && actions && item.action && item.priority === 'answer' ? item.action : null
	);
	// The row's own answer buttons, in its menu too (the same `runAction`, the same words).
	const yesWords = (a: NoticeAction) =>
		a.type === 'cover' ? 'Yes, I can' : a.type === 'swap' ? 'Yes, swap' : "I'll be there";
	const answers = (a: NoticeAction) => [
		{
			label: yesWords(a),
			icon: 'check' as const,
			onselect: () => void runAction(a, 'yes', onanswered)
		},
		a.type !== 'confirm' && {
			label: a.type === 'cover' || a.type === 'swap' ? 'No' : "Can't",
			onselect: () => void runAction(a, 'no', onanswered)
		}
	];
</script>

<div
	class="row"
	class:unread={item.unread}
	class:selected
	use:contextMenu={{
		items: () =>
			linkMenu(item.title, href, act ? answers(act) : false, [
				item.unread && onread && !held && { label: 'Mark as read', icon: 'check', onselect: onread }
			]),
		links: href
	}}
>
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
		{#if !act && !held}
			<span class="go" aria-hidden="true"><Icon name="chevron" size={18} /></span>
		{/if}
	</a>
	{#if item.unread && onread && !held}
		<span class="menu">
			<Menu
				icon="more"
				label="More for {item.title}"
				items={[{ label: 'Mark as read', onselect: onread }]}
			/>
		</span>
	{/if}
	{#if held}
		<div class="quick" role="status">
			<StatusChip state="state-done" label={held} />
		</div>
	{:else if act}
		<div class="quick" data-tour="notice-actions">
			<NoticeActions action={act} title={item.title} {onanswered} />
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
	/* Two lines before it is cut: a time or a room is never lost to the answer buttons. */
	.detail {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow: hidden;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow-wrap: anywhere;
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
	.menu {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--tap);
		min-height: var(--tap);
		margin-right: var(--s-2);
	}
	/* The buttons sit at the row's end, and drop under the title when the room runs out. */
	.quick {
		flex: 0 0 auto;
		margin-left: auto;
		padding: 0 var(--s-4) var(--s-2);
	}
	/* With room for one line the "more" button is last in every row, so the column of them
	   runs straight down the list whether or not a row has answer buttons. */
	@media (min-width: 720px) {
		.quick {
			order: 2;
			padding: 0 var(--s-2) 0 0;
		}
		.menu {
			order: 3;
		}
	}
</style>
