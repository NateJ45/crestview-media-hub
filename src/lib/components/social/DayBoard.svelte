<script lang="ts" module>
	import type { ComponentProps } from 'svelte';
	import type PostTileType from './PostTile.svelte';

	export type TilePost = ComponentProps<typeof PostTileType>['post'];
</script>

<script lang="ts" generics="P extends TilePost">
	import { contextMenu, linkGroup } from '../ui/context-menu.svelte.js';
	// The week planner "By day": the same posts as the stage board, Monday to Sunday, "Any day"
	// last: one panel, a row per day (the day and its count on the left from 1024px, its posts
	// laid across as tiles), a hairline between days. Seven columns squeezed a tile to 160px and
	// cut its words (2026-12-05, consistency pass); an empty day is one quiet line. Each post keeps its stage as a word and
	// moves by its Move menu, through the same `onmove` as the stage board. Nothing here counts
	// who made what; an empty day says so calmly.
	import { Badge, Menu } from '../ui/index.js';
	import PostTile from './PostTile.svelte';
	import { groupByDay } from '#lib/social-day.js';
	import { dayWords } from '#lib/social.js';
	import { plural } from '#lib/format.js';
	import { targetsFor, movedWords, type Stage } from '#lib/stage-board.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		days,
		posts,
		stages,
		canMove,
		onmove,
		canManage
	}: {
		days: string[];
		posts: P[];
		stages: Stage[];
		canMove: (post: P, to: string) => boolean;
		onmove: (post: P, to: string) => Promise<void> | void;
		canManage: boolean;
	} = $props();

	const groups = $derived(groupByDay(days, posts));
	const stageWord = (id: string) => stages.find((s) => s.id === id)?.label ?? id;

	async function move(p: P, to: string) {
		try {
			await onmove(p, to);
			toast.show({
				message: movedWords(
					p.title,
					stages.find((s) => s.id === to)
				),
				tone: 'ok'
			});
		} catch (e) {
			toast.show({
				message: e instanceof Error ? e.message : 'That did not save. Please try again.',
				tone: 'error'
			});
		}
	}
</script>

<div class="days" role="list" aria-label="Posts by day">
	{#each groups as g (g.day)}
		<section class="day" role="listitem">
			<header>
				<h3>{g.day ? dayWords(g.day) : 'Any day'}</h3>
				<span class="n">{g.posts.length ? plural(g.posts.length, 'post') : 'Nothing yet'}</span>
			</header>
			{#if g.posts.length}
				<ul>
					{#each g.posts as p (p.id)}
						{@const targets = targetsFor(p, stages, canMove)}
						<li
							use:contextMenu={{
								items: () => ({
									label: p.title,
									groups: [
										[
											{ label: 'Open', icon: 'arrow-right', href: `/my/social/${p.id}` },
											...linkGroup(`/my/social/${p.id}`)
										],
										targets.map((t) => ({
											label: `Move to ${t.label}`,
											onselect: () => void move(p, t.id)
										}))
									]
								}),
								links: true
							}}
						>
							<div class="body">
								<Badge>{stageWord(p.stage)}</Badge>
								<PostTile post={p} {canManage} />
							</div>
							{#if targets.length}
								<div class="foot">
									<Menu
										icon="more"
										label="Move {p.title} to another stage"
										items={targets.map((t) => ({
											label: `Move to ${t.label}`,
											onselect: () => void move(p, t.id)
										}))}
									/>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
</div>

<style>
	.days {
		display: grid;
		min-width: 0;
		border-radius: var(--r-lg);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.day {
		min-width: 0;
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3) var(--card-pad);
	}
	.day + .day {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-2);
	}
	h3 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.n {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-1);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
	}
	.foot {
		flex-shrink: 0;
		margin: calc(var(--s-1) * -1) calc(var(--s-1) * -1) 0 0;
	}
	@media (min-width: 1024px) {
		.day {
			grid-template-columns: 9rem minmax(0, 1fr);
			align-items: start;
			gap: var(--s-4);
		}
		header {
			flex-direction: column;
			gap: var(--s-h);
			padding-top: var(--s-1);
		}
	}
</style>
