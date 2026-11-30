<script lang="ts">
	// Triage: a switch between New, Noted, Done and Archived, then one card per piece of
	// feedback: the kind in an icon and a word, who and when, the words, the page it was about,
	// and the buttons to move it on. Archived, never deleted.
	import { flip } from 'svelte/animate';
	import Icon from '../Icon.svelte';
	import { Badge, Button, Card, EmptyState, Segmented } from '../ui/index.js';
	import { FEEDBACK_STATES, kindInfo } from '#lib/feedback.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { prefersReducedMotion, rise } from '#lib/motion.js';
	import type { Feedback } from '#lib/server/feedback.js';

	let { items }: { items: Feedback[] } = $props();

	let view = $state('new');
	const inView = (i: Feedback, v: string) =>
		v === 'archived' ? i.archived : !i.archived && i.state === v;
	const views = $derived(
		[...FEEDBACK_STATES, { id: 'archived', label: 'Archived' }].map((s) => ({
			value: s.id,
			label: `${s.label} ${items.filter((i) => inView(i, s.id)).length}`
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
</script>

<div class="stack">
	<Segmented
		tour="feedback-views"
		name="fb-view"
		legend="Which feedback"
		bind:value={view}
		options={views}
	/>

	{#if shown.length === 0}
		<Card>
			<EmptyState title={view === 'new' ? 'Nothing new' : 'Nothing here'} icon="check">
				Anyone signed in can send feedback from their name menu or from More.
			</EmptyState>
		</Card>
	{:else}
		<ul class="grid">
			{#each shown as f (f.id)}
				<li
					animate:flip={{ duration: prefersReducedMotion() ? 0 : 200 }}
					in:rise={{ duration: 180 }}
				>
					<Card>
						<div class="top">
							<Badge tone={tone[f.kind]}>
								<span class="kind">
									<Icon name={kindInfo(f.kind).icon} size={14} />{kindInfo(f.kind).label}
								</span>
							</Badge>
							{#if f.sunday}<Badge tone="warn" dot>Sunday's service</Badge>{/if}
							<span class="meta">{f.name}, {when(f.createdAt)}</span>
						</div>
						<p class="msg">{f.message}</p>
						{#if f.doing}<p class="meta">Was doing: {f.doing}</p>{/if}
						{#if f.path}<p class="meta">Page: <code>{f.path}</code></p>{/if}
						<div class="acts">
							{#if !f.archived}
								{#each FEEDBACK_STATES.filter((s) => s.id !== f.state) as s (s.id)}
									<form method="POST" action="?/state" use:busyEnhance={opts(f.id)}>
										<input type="hidden" name="id" value={f.id} />
										<input type="hidden" name="state" value={s.id} />
										<Button type="submit" size="sm" variant="secondary" disabled={busy === f.id}>
											{s.id === 'new' ? 'Back to new' : `Mark ${s.label.toLowerCase()}`}
										</Button>
									</form>
								{/each}
							{/if}
							<form method="POST" action="?/archive" use:busyEnhance={opts(f.id)}>
								<input type="hidden" name="id" value={f.id} />
								<input type="hidden" name="archived" value={f.archived ? '0' : '1'} />
								<Button type="submit" size="sm" variant="quiet" disabled={busy === f.id}>
									{f.archived ? 'Bring back' : 'Archive'}
								</Button>
							</form>
						</div>
					</Card>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: var(--gutter);
		align-items: stretch;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	li > :global(*) {
		flex: 1;
	}
	.top,
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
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
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.acts {
		margin-top: auto;
	}
</style>
