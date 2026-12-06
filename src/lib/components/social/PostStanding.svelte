<script lang="ts">
	// "Where it stands": a four-step track (Idea, Being made, Ready to post, Posted: the current
	// step named in words, done steps ticked), who is making it, what still blocks it, then ONE
	// forward button. A refused move still shows its button, disabled, with the reason above it
	// in a calm grey box (never red, and it names pictures, never who is in them). "I'll make
	// it" or "Let someone else make it" sits under it; going back, next week and taking it off
	// the board are in the card's More menu (each a plain form, so nothing needs a drag).
	import { enhance, type SubmitFunction } from '$app/forms';
	import Icon from '../Icon.svelte';
	import { Button, Card, Hidden, Menu } from '#lib/components/ui/index.js';
	import {
		MOVE_BUTTON,
		STATES,
		nextState,
		prevState,
		stateWords,
		type PostState
	} from '#lib/social.js';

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
	const gated = $derived((forward === 'ready' || forward === 'posted') && (blocked || needsOk));
	const leaderOnly = $derived(forward === 'posted' && !canManage);
	const canForward = $derived(!!forward && !leaderOnly && !gated);
	const canBack = $derived(!!back && (p.state !== 'posted' || canManage));
	// An idea nobody has taken: "I'll make it" takes it AND moves it on, so it is the one button.
	const takeIsForward = $derived(p.state === 'idea' && !p.maker);
	const at = $derived(STATES.findIndex((s) => s.key === p.state));

	const submit = (id: string) =>
		(document.getElementById(id) as HTMLFormElement | null)?.requestSubmit();
	const more = $derived([
		...(back && canBack
			? [
					{
						label: `Back to ${stateWords(back).toLowerCase()}`,
						icon: 'arrow-left' as const,
						onselect: () => submit('sp-back')
					}
				]
			: []),
		...(canManage && p.state !== 'posted'
			? [
					{
						label: 'Move to next week',
						icon: 'calendar' as const,
						onselect: () => submit('sp-carry')
					}
				]
			: []),
		...(canManage
			? [
					{
						label: 'Take off the board',
						icon: 'archive' as const,
						danger: true,
						onselect: () => submit('sp-archive')
					}
				]
			: [])
	]);
</script>

<Card title="Where it stands" titleId="sp-state" sem="social" level={2}>
	{#snippet action()}
		{#if more.length}<Menu icon="more" label="More for this post" items={more} align="end" />{/if}
	{/snippet}
	<ol class="track" aria-label="Stages">
		{#each STATES as s, i (s.key)}
			<li class:done={i < at} class:now={i === at} aria-current={i === at ? 'step' : undefined}>
				<span class="pip" aria-hidden="true">
					{#if i < at}<Icon name="check" size={12} stroke={3} />{/if}
				</span>
				<span class="lbl">{s.label}</span>
			</li>
		{/each}
	</ol>

	<p class="who">
		{#if p.maker}
			{p.mine ? 'You are making it.' : `${p.maker} is making it.`}
		{:else}
			Nobody is making it yet.
		{/if}
		{#if p.posted}Marked posted by {p.posted.by}.{/if}
		{#if p.carriedFrom}Moved on from an earlier week.{/if}
	</p>

	{#if blocked && (p.state === 'idea' || p.state === 'making')}
		<div class="blocked" role="status">
			<p class="bt"><Icon name="info" size={16} />Not cleared to post yet</p>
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
		{#if forward && !takeIsForward}
			<form method="POST" action="?/move" use:enhance={run}>
				<Hidden fields={{ to: forward }} />
				<Button type="submit" {busy} full icon="arrow-right" disabled={dirty || !canForward}>
					{MOVE_BUTTON[forward]}
				</Button>
			</form>
			{#if dirty}
				<p class="quiet">Save your changes first.</p>
			{:else if leaderOnly}
				<p class="quiet">A leader marks it posted once it is out.</p>
			{/if}
		{/if}
		{#if !p.maker}
			<form method="POST" action="?/take" use:enhance={run}>
				<Button
					type="submit"
					{busy}
					full
					variant={takeIsForward ? 'primary' : 'secondary'}
					icon="edit"
				>
					I'll make it
				</Button>
			</form>
		{:else if p.mine && p.state !== 'posted'}
			<form method="POST" action="?/letgo" use:enhance={run}>
				<Button type="submit" {busy} full variant="secondary">Let someone else make it</Button>
			</form>
		{/if}
		{#if back && canBack}
			<form id="sp-back" class="ghost" method="POST" action="?/move" use:enhance={run}>
				<Hidden fields={{ to: back }} />
			</form>
		{/if}
		{#if canManage}
			<form id="sp-carry" class="ghost" method="POST" action="?/carry" use:enhance={run}></form>
			<form id="sp-archive" class="ghost" method="POST" action="?/archive" use:enhance={run}></form>
		{/if}
	</div>
</Card>

<style>
	.track {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--s-1);
		margin: 0 0 var(--s-3);
		padding: 0;
		list-style: none;
		counter-reset: none;
	}
	.track li {
		display: grid;
		justify-items: center;
		gap: var(--s-1);
		position: relative;
		color: var(--ink2);
		font-size: var(--t-xs);
		text-align: center;
	}
	/* The line between steps runs behind the pips. */
	.track li + li::before {
		content: '';
		position: absolute;
		top: calc(var(--s-5) / 2);
		right: 50%;
		width: 100%;
		height: 2px;
		background: var(--ln);
		z-index: 0;
	}
	.track li.done + li::before,
	.track li.done + li.now::before {
		background: var(--acc);
	}
	.pip {
		position: relative;
		z-index: 1;
		display: grid;
		place-items: center;
		width: var(--s-5);
		height: var(--s-5);
		border: 2px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--card);
		color: var(--white);
	}
	.done .pip {
		border-color: var(--acc);
		background: var(--acc);
	}
	.now .pip {
		border-width: var(--s-1);
		border-color: var(--acc);
	}
	.now .lbl {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.lbl {
		line-height: var(--lh-snug);
	}
	.who {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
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
		font-size: var(--t-sm);
	}
	.blocked p {
		margin: 0;
	}
	.bt {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: var(--w-bold);
	}
	.blocked ul {
		margin: var(--s-2) 0 0;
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
	.acts form.ghost {
		display: none;
	}
</style>
