<script lang="ts">
	// Triage inbox (docs/DESIGN.md "Triage inboxes"): a switch between New, Noted, Done and
	// Archived, then ONE panel of rows divided by hairlines. A row leads with the words people
	// sent, then a quiet line (the kind as an icon and a word, who, when, the page); on the right
	// the one next step as a button ("Mark noted") and everything else behind "More". A move
	// toasts and the row leaves the view. Archived, never deleted.
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import Icon from '../Icon.svelte';
	import { Badge, Button, Card, EmptyState, Menu, ViewMenu } from '../ui/index.js';
	import { FEEDBACK_STATES, kindInfo, type FeedbackState } from '#lib/feedback.js';
	import { fixDoor } from '#lib/guide-fix.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { prefersReducedMotion, rise } from '#lib/motion.js';
	import type { Feedback } from '#lib/server/feedback.js';

	let { items, lead }: { items: Feedback[]; lead?: Snippet } = $props();

	let view = $state('new');
	const inView = (i: Feedback, v: string) =>
		v === 'archived' ? i.archived : !i.archived && i.state === v;
	const views = $derived(
		[...FEEDBACK_STATES, { id: 'archived', label: 'Archived' }].map((s) => ({
			value: s.id,
			label: s.label,
			// Archived is a store, not a queue: it shows no count.
			count: s.id === 'archived' ? undefined : items.filter((i) => inView(i, s.id)).length
		}))
	);
	const shown = $derived(items.filter((i) => inView(i, view)));
	const when = (at: string) =>
		new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	const tone = { broke: 'bad', confusing: 'warn', idea: 'info' } as const;
	let busy = $state('');
	const opts = (id: string) => ({
		update: false,
		toast: true,
		busy: (b: boolean) => (busy = b ? id : '')
	});
	// The one next step for a row: New is noted, Noted is done. Done and Archived have none.
	const NEXT: Partial<Record<FeedbackState, FeedbackState>> = { new: 'noted', noted: 'done' };
	const stateWord = (s: FeedbackState) =>
		s === 'new'
			? 'Back to new'
			: `Mark ${FEEDBACK_STATES.find((x) => x.id === s)!.label.toLowerCase()}`;
	// "More" posts the row's own forms, so the page still works without scripts through them.
	const send = (id: string, name: 'state' | 'archive', value: string) => {
		const f = document.getElementById(`fb-${name}-${id}`) as HTMLFormElement | null;
		if (!f) return;
		(f.elements.namedItem(name === 'state' ? 'state' : 'archived') as HTMLInputElement).value =
			value;
		f.requestSubmit();
	};
	const more = (f: Feedback) => [
		...(f.archived
			? []
			: FEEDBACK_STATES.filter((s) => s.id !== f.state && s.id !== NEXT[f.state]).map((s) => ({
					label: stateWord(s.id),
					onselect: () => send(f.id, 'state', s.id)
				}))),
		{
			label: f.archived ? 'Bring back' : 'Archive',
			onselect: () => send(f.id, 'archive', f.archived ? '0' : '1')
		}
	];
	const EMPTY: Record<string, { title: string; words: string }> = {
		new: {
			title: 'Nothing new',
			words: 'Anyone signed in can send feedback from their name menu.'
		},
		noted: {
			title: 'Nothing noted',
			words: 'Feedback you mark noted waits here until it is done.'
		},
		done: { title: 'Nothing done yet', words: 'Feedback you mark done is kept here.' },
		archived: { title: 'Nothing archived', words: 'Archived feedback is kept here, never deleted.' }
	};
</script>

<div class="stack">
	<div class="views" data-tour="feedback-views">
		{@render lead?.()}
		<ViewMenu label="Status" options={views} value={view} onpick={(v) => (view = v)} />
	</div>

	<Card pad={shown.length ? 'flush' : 'md'}>
		{#if shown.length === 0}
			<EmptyState title={EMPTY[view].title} icon="check" kind={view === 'new' ? 'done' : 'nobody'}>
				{EMPTY[view].words}
			</EmptyState>
		{:else}
			<ul class="rows">
				{#each shown as f (f.id)}
					{@const next = f.archived ? undefined : NEXT[f.state]}
					{@const fix = f.archived || f.state === 'done' ? null : fixDoor(f)}
					<li
						animate:flip={{ duration: prefersReducedMotion() ? 0 : 200 }}
						in:rise={{ duration: 180 }}
					>
						<div class="body">
							<p class="msg">{f.message}</p>
							<p class="meta">
								<Badge tone={tone[f.kind]}>
									<span class="kind">
										<Icon name={kindInfo(f.kind).icon} size={14} />{kindInfo(f.kind).label}
									</span>
								</Badge>
								{#if f.sunday}<Badge tone="warn" dot>Sunday's service</Badge>{/if}
								<span>{f.name}, {when(f.createdAt)}</span>
								{#if f.path && !fix}<a href={f.path}>{f.path}</a>{/if}
							</p>
							{#if f.doing}<p class="meta">Was doing: {f.doing}</p>{/if}
						</div>
						<div class="acts">
							<!-- About a guide or a lesson: straight to its words, open for editing. -->
							{#if fix}
								<Button size="sm" variant="secondary" icon="edit" href={fix}>Put it right</Button>
							{/if}
							<form
								id="fb-state-{f.id}"
								method="POST"
								action="?/state"
								use:busyEnhance={opts(f.id)}
							>
								<input type="hidden" name="id" value={f.id} />
								<input type="hidden" name="state" value={next ?? 'new'} />
								{#if next}
									<Button
										type="submit"
										size="sm"
										variant="secondary"
										icon="check"
										busy={busy === f.id}
									>
										{stateWord(next)}
									</Button>
								{/if}
							</form>
							<form
								id="fb-archive-{f.id}"
								method="POST"
								action="?/archive"
								use:busyEnhance={opts(f.id)}
							>
								<input type="hidden" name="id" value={f.id} />
								<input type="hidden" name="archived" value={f.archived ? '0' : '1'} />
								{#if !next}
									<Button type="submit" size="sm" variant="secondary" busy={busy === f.id}>
										{f.archived ? 'Bring back' : 'Archive'}
									</Button>
								{/if}
							</form>
							{#if next || !f.archived}
								<Menu
									icon="more"
									label="More for this feedback"
									items={next ? more(f) : more(f).slice(0, -1)}
								/>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</Card>
</div>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
		margin-bottom: var(--gutter);
	}
	.views {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		min-width: 0;
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3) var(--s-5);
		padding: var(--s-4) var(--gutter);
		min-width: 0;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	.body {
		flex: 1 1 18rem;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.acts {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		flex: none;
	}
	.acts form:not(:has(button)) {
		display: none;
	}
	.kind {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.msg {
		white-space: pre-line;
		max-width: 72ch;
		color: var(--ink);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.meta a {
		color: inherit;
	}
	@media (max-width: 639.98px) {
		li {
			flex-direction: column;
		}
		.body {
			flex: none;
		}
	}
</style>
