<script lang="ts">
	// One post card on the week planner (StageBoard draws the frame and the Move menu). The name
	// opens the post card page; under it: the format, the day and where it goes, who is making
	// it (first name only), the checklist in words and how many pictures or clips it carries.
	// "I'll make it" when nobody is on it yet; "Next week" for the Creative leader on anything
	// not yet posted. Calm throughout: no red, no countdown.
	import { enhance } from '$app/forms';
	import { Badge, Button } from '../ui/index.js';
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

	const meta = $derived(
		[
			formatDef(post.format).label,
			post.day ? dayWords(post.day) : 'Any day',
			platformWords(post.platform, post.account ?? 'main')
		].join('. ')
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
	<a class="name" href="/my/social/{post.id}">{post.title}</a>
	<p class="meta">{meta}</p>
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
		{#if post.changeNote && post.stage === 'making'}<p class="who">{post.changeNote}</p>{/if}
	{/if}
	<p class="who">
		{#if post.maker}
			{post.mine ? 'You are making it' : `${post.maker} is making it`}
		{:else}
			Nobody on it yet
		{/if}
	</p>
	<div class="chips">
		{#if post.checks}
			<Badge tone={post.checks.done === post.checks.total ? 'ok' : 'neutral'}>
				{post.checks.words}
			</Badge>
		{/if}
		<Badge>{post.media === 1 ? '1 picture or clip' : `${post.media} pictures or clips`}</Badge>
		{#if post.carried}<Badge tone="info">From last week</Badge>{/if}
	</div>
	{#if !post.maker || (canManage && post.stage !== 'posted')}
		<div class="acts">
			{#if !post.maker}
				<form method="POST" action="?/take" use:enhance={run}>
					<input type="hidden" name="id" value={post.id} />
					<Button size="sm" variant="secondary" icon="edit" {busy}>
						I'll make it<span class="visually-hidden">: {post.title}</span>
					</Button>
				</form>
			{/if}
			{#if canManage && post.stage !== 'posted'}
				<form method="POST" action="?/carry" use:enhance={run}>
					<input type="hidden" name="id" value={post.id} />
					<Button size="sm" variant="quiet" icon="arrow-right" {busy}>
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
		align-items: flex-start;
		gap: var(--s-1);
		min-width: 0;
		height: 100%;
	}
	.name {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		margin: calc(var(--s-2) * -1) 0 calc(var(--s-2) * -1);
		color: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.name:hover {
		color: var(--acc);
		text-decoration: underline;
	}
	.name:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
		border-radius: var(--r-sm);
	}
	.meta,
	.who {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.chips,
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
	}
	/* Actions sit at the foot of the tile, so they line up from card to card in a row. */
	.acts {
		margin-top: auto;
		padding-top: var(--s-1);
	}
</style>
