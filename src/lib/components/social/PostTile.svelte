<script lang="ts">
	// One post card on the week planner (StageBoard draws the frame and the Move menu). Read top
	// to bottom like a work-item card: the kind (icon and word) with the day on the right, the
	// name (a link to the post card, two lines at most, the full name in its title), a thin
	// checklist bar, then one facts line: who is making it (first name only), the checklist as
	// "3/8" and how many pictures or clips. Where it goes shows only when it is not the usual
	// pair. "I'll make it" when nobody is on it yet; "Next week" for the Creative leader on
	// anything not yet posted. Calm throughout: no red, no countdown.
	import { keepQuery } from '#lib/keep-query.js';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import Icon from '../Icon.svelte';
	import { Avatar, Badge, Button } from '../ui/index.js';
	import YouthStatus from './YouthStatus.svelte';
	import { dayWords, formatDef, platformWords, type Platform } from '#lib/social.js';

	let {
		post,
		canManage
	}: {
		post: {
			id: string;
			stage: string;
			title: string;
			format: string;
			platform: Platform;
			day: string | null;
			maker: string | null;
			mine: boolean;
			media: number;
			checks: { done: number; total: number; words: string } | null;
			carried: boolean;
			/** Youth cards (account 'youth') carry the calm state words; Main cards leave these out. */
			account?: 'main' | 'youth';
			checkAsked?: boolean;
			approved?: boolean;
			takenDown?: boolean;
			changeNote?: string;
			prompts?: string[];
		};
		canManage: boolean;
	} = $props();

	// One stroke icon per kind of post, always beside its word.
	const KIND_ICON = {
		quote: 'chat',
		clip: 'video',
		carousel: 'layers',
		'photo-dump': 'image',
		spotlight: 'user',
		event: 'calendar'
	} as const;
	const kindIcon = $derived(KIND_ICON[post.format as keyof typeof KIND_ICON] ?? 'doc');
	const where = $derived(
		post.platform === 'both' ? '' : platformWords(post.platform, post.account ?? 'main')
	);
	const done = $derived(!!post.checks && post.checks.done === post.checks.total);
	const pct = $derived(
		post.checks ? Math.round((post.checks.done / Math.max(1, post.checks.total)) * 100) : 0
	);
	const mediaWords = $derived(
		post.media === 1 ? '1 picture or clip' : `${post.media} pictures or clips`
	);
	let busy = $state(false);
	const run = () => {
		busy = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
		};
	};
</script>

<div class="pt" data-tour="social-card">
	<p class="top">
		<span class="kind"><Icon name={kindIcon} size={15} />{formatDef(post.format).label}</span>
		<span class="day">{post.day ? dayWords(post.day) : 'Any day'}</span>
	</p>
	<a class="name" href="/my/social/{post.id}" title={post.title}>{post.title}</a>
	{#if where}<p class="sub">{where} only</p>{/if}
	{#if post.account === 'youth'}
		<YouthStatus
			post={{
				state: post.stage,
				checkAsked: !!post.checkAsked,
				approved: !!post.approved,
				takenDown: !!post.takenDown,
				changeNote: post.changeNote ?? ''
			}}
		/>
		{#if post.changeNote && post.stage === 'making'}<p class="sub">{post.changeNote}</p>{/if}
	{/if}
	{#if post.checks}
		<span class="bar" class:done style:--pct="{pct}%" aria-hidden="true"></span>
	{/if}
	<div class="facts">
		<span class="who" class:nobody={!post.maker}>
			{#if post.maker}
				<Avatar name={post.maker} size={24} />
				<span class="nm">
					{post.mine ? 'You' : post.maker}<span class="visually-hidden">, making it</span>
				</span>
			{:else}
				<span class="ring" aria-hidden="true"></span>
				<span class="nm">Nobody yet</span>
			{/if}
		</span>
		<span class="nums">
			{#if post.checks}
				<span class="num" class:done title={post.checks.words}>
					<Icon name="check" size={14} stroke={2.4} />{post.checks.done}/{post.checks.total}<span
						class="visually-hidden"
					>
						checked
					</span>
				</span>
			{/if}
			<span class="num" title={mediaWords}>
				<Icon name="image" size={14} />{post.media}<span class="visually-hidden">
					{post.media === 1 ? 'picture or clip' : 'pictures or clips'}
				</span>
			</span>
		</span>
	</div>
	{#if post.carried}<span class="carried"><Badge tone="info">From last week</Badge></span>{/if}
	{#if !post.maker || (canManage && post.stage !== 'posted')}
		<div class="acts">
			{#if !post.maker}
				<form method="POST" action={keepQuery(page.url, 'take')} use:enhance={run}>
					<input type="hidden" name="id" value={post.id} />
					<Button type="submit" size="sm" variant="secondary" icon="edit" {busy}>
						I'll make it<span class="visually-hidden">: {post.title}</span>
					</Button>
				</form>
			{/if}
			{#if canManage && post.stage !== 'posted'}
				<form method="POST" action={keepQuery(page.url, 'carry')} use:enhance={run}>
					<input type="hidden" name="id" value={post.id} />
					<Button type="submit" size="sm" variant="quiet" icon="arrow-right" {busy}>
						Next week<span class="visually-hidden">: move {post.title}</span>
					</Button>
				</form>
			{/if}
		</div>
	{/if}
</div>

<style>
	.pt {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--s-2);
		min-width: 0;
		height: 100%;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.kind {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-width: 0;
		color: var(--a-pink);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.day {
		flex: none;
		font-variant-numeric: tabular-nums;
	}
	.name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		color: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		text-decoration: none;
	}
	.name:hover {
		color: var(--acc);
		text-decoration: underline;
	}
	.name:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.sub {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.bar {
		display: block;
		height: var(--s-1);
		border-radius: var(--r-pill);
		background:
			linear-gradient(var(--acc), var(--acc)) 0 0 / var(--pct) 100% no-repeat,
			var(--sf2);
		transition: background-size var(--dur-3) var(--ease-out);
	}
	.bar.done {
		background: var(--ok);
	}
	.facts {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.nm {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.who.nobody {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.ring {
		flex: none;
		width: var(--s-6);
		height: var(--s-6);
		border: 1px dashed var(--ink3);
		border-radius: var(--r-pill);
	}
	.nums {
		display: inline-flex;
		flex: none;
		gap: var(--s-3);
		font-variant-numeric: tabular-nums;
	}
	.num {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.num.done {
		color: var(--ok);
		font-weight: var(--w-semi);
	}
	.carried {
		display: flex;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		/* Actions sit at the foot of the tile, so they line up from card to card in a row. */
		margin-top: auto;
		padding-top: var(--s-1);
		border-top: 1px solid var(--ln);
	}
</style>
