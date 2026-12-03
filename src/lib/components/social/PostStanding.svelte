<script lang="ts">
	// "Where it stands": the state in words, what still blocks it, and the buttons that move it.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, Hidden } from '#lib/components/ui/index.js';
	import { MOVE_BUTTON, nextState, prevState, stateWords, type PostState } from '#lib/social.js';

	let {
		post: p,
		safety,
		canManage,
		canLibrary,
		needsOk = false,
		dirty,
		busy,
		run
	}: {
		post: {
			state: string;
			maker?: string | null;
			mine?: boolean;
			posted?: { by: string } | null;
			carriedFrom?: unknown;
		};
		safety: { id: string; words: string }[];
		canManage: boolean;
		canLibrary: boolean;
		/** A post made from a sermon clip that still waits for the preacher's OK. */
		needsOk?: boolean;
		dirty: boolean;
		busy: boolean;
		run: SubmitFunction;
	} = $props();

	const forward = $derived(nextState(p.state as PostState));
	const back = $derived(prevState(p.state as PostState));
	const blocked = $derived(safety.length > 0);
	const canForward = $derived(
		!!forward &&
			(forward !== 'posted' || canManage) &&
			!((forward === 'ready' || forward === 'posted') && (blocked || needsOk))
	);
	const canBack = $derived(!!back && (p.state !== 'posted' || canManage));
</script>

<Card title="Where it stands" titleId="sp-state" sem="social" level={2}>
	<p class="state">
		<strong>{stateWords(p.state as PostState)}</strong>
		{#if p.posted}<span class="quiet">Marked by {p.posted.by}</span>{/if}
		{#if p.carriedFrom}<span class="quiet">Moved on from an earlier week</span>{/if}
	</p>

	{#if blocked && (p.state === 'idea' || p.state === 'making')}
		<div class="blocked" role="status">
			<p><strong>Not cleared to post yet</strong></p>
			<ul>
				{#each safety as s (s.id)}
					<li>
						{#if canLibrary}
							<a href="/admin/media/{s.id}">{s.id}</a>
						{:else}
							{s.id}
						{/if}
						{s.words}
					</li>
				{/each}
			</ul>
			{#if !canLibrary}
				<p class="quiet">A leader clears pictures in the media library.</p>
			{/if}
		</div>
	{/if}

	{#if needsOk && (p.state === 'idea' || p.state === 'making')}
		<p class="quiet need">This clip needs the preacher's OK before it can be ready.</p>
	{/if}

	<div class="acts">
		{#if forward && canForward}
			<form method="POST" action="?/move" use:enhance={run}>
				<Hidden fields={{ to: forward }} />
				<Button {busy} full icon="arrow-right" disabled={dirty}>
					{MOVE_BUTTON[forward]}
				</Button>
			</form>
		{/if}
		{#if dirty}<p class="quiet">Save your changes first.</p>{/if}
		{#if !p.maker}
			<form method="POST" action="?/take" use:enhance={run}>
				<Button {busy} full variant="secondary" icon="edit">I'll make it</Button>
			</form>
		{:else if p.mine && p.state !== 'posted'}
			<form method="POST" action="?/letgo" use:enhance={run}>
				<Button {busy} full variant="quiet">Let someone else make it</Button>
			</form>
		{/if}
		{#if back && canBack}
			<form method="POST" action="?/move" use:enhance={run}>
				<Hidden fields={{ to: back }} />
				<Button {busy} full variant="quiet" icon="arrow-left">
					Back to {stateWords(back).toLowerCase()}
				</Button>
			</form>
		{/if}
		{#if canManage && p.state !== 'posted'}
			<form method="POST" action="?/carry" use:enhance={run}>
				<Button {busy} full variant="quiet" icon="calendar">Move to next week</Button>
			</form>
		{/if}
		{#if canManage}
			<form method="POST" action="?/archive" use:enhance={run}>
				<Button {busy} full variant="quiet" icon="archive">Take off the board</Button>
			</form>
		{/if}
	</div>
</Card>

<style>
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.state {
		display: grid;
		gap: var(--s-h);
		margin: 0 0 var(--s-3);
	}
	.need {
		margin-bottom: var(--s-3);
	}
	.blocked {
		margin-bottom: var(--s-3);
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.blocked p {
		margin: 0;
	}
	.blocked ul {
		margin: var(--s-2) 0;
		padding-left: 1.2em;
		overflow-wrap: anywhere;
	}
	.acts {
		display: grid;
		gap: var(--s-2);
	}
	.acts form {
		margin: 0;
	}
</style>
