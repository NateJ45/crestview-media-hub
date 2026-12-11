<script lang="ts">
	// "Assigned to you" rows on the Academy home (docs/REFERENCE.md "Assigned learning", DESIGN.md "Assigned
	// learning"): the kind's icon tile, the title (the whole row is its link), one muted line of
	// kind and progress, the leader's note under it, and at the end the state as a word with the
	// date beneath. Only a link gets a button (Mark done / Not done after all). Words are neutral;
	// nothing here is red, and a passed date is a plain fact.
	import { busyEnhance, menuAction } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { contextMenu, linkMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { Badge, Button, IconTile } from '#lib/components/ui/index.js';
	import Hidden from '#lib/components/ui/Hidden.svelte';
	import {
		KIND_WORDS,
		STATE_WORDS,
		type AssignKind,
		type AssignState
	} from '#lib/learning-assign.js';

	let {
		items
	}: {
		items: {
			id: string;
			kind: AssignKind;
			title: string;
			href: string;
			state: AssignState;
			detail: string;
			dueWords: string;
			note: string;
			linkDoneAt: string | null;
		}[];
	} = $props();

	const SEM: Record<AssignKind, string> = {
		course: 'courses',
		guide: 'guides',
		path: 'paths',
		link: 'find-video'
	};
	const TONE = { assigned: 'neutral', started: 'info', done: 'ok' } as const;

	// Mark done (and back) shows at once (DESIGN.md "Saves that show at once"): D1 only.
	const marks = new Overlay<boolean>();
	const isDone = (it: (typeof items)[number]) => marks.shown(it.id, !!it.linkDoneAt);
	const stateOf = (it: (typeof items)[number]): AssignState =>
		marks.has(it.id) ? (isDone(it) ? 'done' : 'assigned') : it.state;
</script>

<ul class="assigned">
	{#each items as it (it.id)}
		<li
			class:done={stateOf(it) === 'done'}
			use:contextMenu={() =>
				it.kind === 'link'
					? linkMenu(it.title, it.href, [
							{
								label: isDone(it) ? 'Not done after all' : 'Mark done',
								icon: 'check',
								onselect: () => {
									const next = !isDone(it);
									void marks.run(it.id, next, () =>
										menuAction('?/tick', { id: it.id, done: next ? '1' : '0' })
									);
								}
							}
						])
					: null}
		>
			<IconTile sem={SEM[it.kind]} />
			<div class="what">
				<a
					class="t"
					href={it.href}
					target={it.kind === 'link' ? '_blank' : undefined}
					rel={it.kind === 'link' ? 'noopener noreferrer' : undefined}
				>
					{it.title}{#if it.kind === 'link'}<span class="visually-hidden">
							(opens in a new tab)
						</span>{/if}
				</a>
				<span class="meta">
					{[KIND_WORDS[it.kind], it.detail, it.dueWords].filter(Boolean).join(' · ')}
				</span>
				{#if it.note}<span class="note">{it.note}</span>{/if}
			</div>
			<div class="end">
				<Badge tone={TONE[stateOf(it)]}>{STATE_WORDS[stateOf(it)]}</Badge>
			</div>
			{#if it.kind === 'link'}
				<form
					method="POST"
					action="?/tick"
					use:busyEnhance={marks.enhance(it.id, !isDone(it), { offline: true })}
				>
					<Hidden fields={{ id: it.id, done: isDone(it) ? '0' : '1' }} />
					<Button type="submit" variant="secondary" size="sm">
						{isDone(it) ? 'Not done after all' : 'Mark done'}
					</Button>
				</form>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.assigned {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.assigned > li {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--s-1) var(--s-3);
		padding: var(--s-3) var(--card-pad);
		border-top: 1px solid var(--ln);
		transition: background var(--dur-1) var(--ease-out);
	}
	.assigned > li:first-child {
		border-top: 0;
	}
	.assigned > li:hover,
	.assigned > li:has(.t:focus-visible) {
		background: var(--sf2);
	}
	.what {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.t {
		display: inline-block;
		min-block-size: var(--s-6); /* WCAG 2.5.8: a 24px target at every text size */
		color: var(--ink);
		font-weight: var(--w-semi);
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	/* The whole row is the title's link; the form's button sits above it. */
	.t::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.t:focus-visible {
		outline: 0;
	}
	.assigned > li:has(.t:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.meta {
		text-wrap: pretty;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		padding-left: var(--s-2);
		border-left: 2px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.end {
		display: flex;
	}
	.done .t {
		color: var(--ink2);
	}
	form {
		position: relative;
		grid-column: 2 / -1;
	}
</style>
