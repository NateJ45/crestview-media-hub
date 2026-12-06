<script lang="ts">
	// A youth card's "Where it stands" (docs/REFERENCE.md "Social desk", youth account): the state and the
	// calm word beside it, the note when it was sent back, what still stands between the card and
	// Ready to post, and the buttons for what this person may do. The maker asks for a check; an
	// approver ticks "People checked", approves, sends back with a short note, marks Posted and
	// records a take-down. Every button is a plain form, so nothing needs a drag. Nothing here
	// posts anything or tells anyone: the posting happens in the apps.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, Field, Hidden } from '#lib/components/ui/index.js';
	import Icon from '../Icon.svelte';
	import YouthStatus from './YouthStatus.svelte';
	import { stateWords, type PostState } from '#lib/social.js';
	import { takedownWords } from '#lib/social-youth.js';
	import { ENDED_LINK_WORDS } from '#lib/youth-ok.js';

	type At = { at: string; by: string } | null;
	let {
		post: p,
		safety,
		youthSafety,
		canApprove,
		reasons,
		noteMax,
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
			checkAsked: At;
			peopleChecked: At;
			approved: At;
			changeNote: string;
			takenDown: (NonNullable<At> & { reason: string | null }) | null;
		};
		safety: { id: string; words: string }[];
		youthSafety: {
			checklistDone: boolean;
			peopleChecked: boolean;
			ok: boolean;
			/** Approvers only: someone picked has left the OK-to-post list. */
			listEnded?: boolean;
		};
		canApprove: boolean;
		reasons: readonly { key: string; label: string }[];
		noteMax: number;
		dirty: boolean;
		busy: boolean;
		run: SubmitFunction;
	} = $props();

	const st = $derived(p.state as PostState);
	let note = $state('');
	// Once a note has gone, the box is empty for the next one.
	$effect(() => {
		if (p.changeNote) note = '';
	});
	let reason = $state('');
	const when = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	const status = $derived({
		state: p.state,
		checkAsked: p.checkAsked !== null,
		approved: p.approved !== null,
		takenDown: p.takenDown !== null,
		changeNote: p.changeNote
	});
	const rows = $derived([
		{ done: youthSafety.checklistDone, text: 'Youth checklist ticked', note: '' },
		{
			done: youthSafety.peopleChecked,
			text: 'People checked',
			note: p.peopleChecked ? `${p.peopleChecked.by}, ${when(p.peopleChecked.at)}` : ''
		},
		{ done: safety.length === 0, text: 'Pictures and clips cleared', note: '' }
	]);
</script>

<Card title="Where it stands" titleId="sp-state" sem="social" level={2}>
	<p class="state">
		<strong>{stateWords(st)}</strong>
		<YouthStatus post={status} />
		{#if p.posted}<span class="quiet">Marked by {p.posted.by}</span>{/if}
		{#if p.approved}<span class="quiet">
				Approved by {p.approved.by}, {when(p.approved.at)}
			</span>{/if}
		{#if p.carriedFrom}<span class="quiet">Moved on from an earlier week</span>{/if}
	</p>

	{#if p.takenDown}
		<p class="note" role="status">
			Taken down{p.takenDown.reason ? `: ${takedownWords(p.takenDown.reason)}` : ''}. Marked by
			{p.takenDown.by}, {when(p.takenDown.at)}.
		</p>
	{/if}

	{#if p.changeNote && st === 'making'}
		<div class="note" role="status">
			<strong>Needs a change</strong>
			<span>{p.changeNote}</span>
		</div>
	{/if}

	<ul class="list" aria-label="Before it can go out">
		{#each rows as r (r.text)}
			<li>
				<Icon name={r.done ? 'check' : 'clock'} size={16} />
				<span>
					{r.text}: <strong>{r.done ? 'done' : 'not yet'}</strong>
					{#if r.note}<span class="quiet">({r.note})</span>{/if}
				</span>
			</li>
		{/each}
	</ul>

	{#if youthSafety.listEnded}
		<p class="note" role="status">{ENDED_LINK_WORDS}</p>
	{/if}

	{#if safety.length && (st === 'idea' || st === 'making')}
		<ul class="blocked" aria-label="Not cleared to post yet">
			{#each safety as s (s.id)}
				<li>{s.id} {s.words}</li>
			{/each}
		</ul>
	{/if}

	<div class="acts">
		{#if dirty}<p class="quiet">Save your changes first.</p>{/if}

		{#if st === 'idea'}
			<form method="POST" action="?/move" use:enhance={run}>
				<Hidden fields={{ to: 'making' }} />
				<Button type="submit" {busy} full icon="arrow-right" disabled={dirty}>
					Start making it
				</Button>
			</form>
		{/if}

		{#if st === 'making'}
			{#if p.checkAsked && !p.changeNote}
				<p class="quiet">Asked for a check by {p.checkAsked.by}. An approver will look.</p>
			{:else}
				<form method="POST" action="?/askCheck" use:enhance={run}>
					<Button type="submit" {busy} full icon="arrow-right" disabled={dirty}>
						Ask for a check
					</Button>
				</form>
			{/if}
		{/if}

		{#if canApprove && (st === 'making' || st === 'ready')}
			<form method="POST" action="?/peopleChecked" use:enhance={run}>
				<label class="step">
					<input
						type="checkbox"
						name="on"
						checked={p.peopleChecked !== null}
						onchange={(e) => e.currentTarget.form?.requestSubmit()}
					/>
					<span>
						People checked
						<span class="hint">I looked at who is in the pictures and they are fine to show.</span>
					</span>
				</label>
			</form>
		{/if}

		{#if canApprove && st === 'making'}
			<form method="POST" action="?/move" use:enhance={run}>
				<Hidden fields={{ to: 'ready' }} />
				<Button type="submit" {busy} full icon="check" disabled={dirty || !youthSafety.ok}>
					Ready to post
				</Button>
			</form>
		{/if}

		{#if canApprove && st === 'ready'}
			<form method="POST" action="?/move" use:enhance={run}>
				<Hidden fields={{ to: 'posted' }} />
				<Button type="submit" {busy} full icon="check" disabled={dirty}>Mark as posted</Button>
			</form>
		{/if}

		<!-- Only a card that is waiting for a check, or already ready, can be sent back. -->
		{#if canApprove && (st === 'ready' || (st === 'making' && p.checkAsked))}
			<form method="POST" action="?/needsChange" use:enhance={run} class="change stack">
				<Field
					label="Needs a change"
					id="yc-note"
					name="note"
					bind:value={note}
					max={noteMax}
					hint="One line on what to change. It goes back to being made."
				/>
				<Button type="submit" {busy} full variant="secondary" icon="edit" disabled={!note.trim()}>
					Send back with this note
				</Button>
			</form>
		{/if}

		{#if canApprove && st === 'posted' && !p.takenDown}
			<form method="POST" action="?/takeDown" use:enhance={run} class="change stack">
				<Field
					label="Taken down"
					id="yc-reason"
					name="reason"
					type="select"
					bind:value={reason}
					options={[
						{ value: '', label: 'Pick why' },
						...reasons.map((r) => ({ value: r.key, label: r.label }))
					]}
					hint="Record it here after you remove the post in the app. Nothing is deleted."
				/>
				<Button type="submit" {busy} full variant="secondary" icon="archive" disabled={!reason}>
					Mark as taken down
				</Button>
			</form>
		{/if}

		{#if !p.maker}
			<form method="POST" action="?/take" use:enhance={run}>
				<Button type="submit" {busy} full variant="secondary" icon="edit">I'll make it</Button>
			</form>
		{:else if p.mine && st !== 'posted'}
			<form method="POST" action="?/letgo" use:enhance={run}>
				<Button type="submit" {busy} full variant="quiet">Let someone else make it</Button>
			</form>
		{/if}

		{#if st === 'making' || (st === 'ready' && canApprove)}
			<form method="POST" action="?/move" use:enhance={run}>
				<Hidden fields={{ to: st === 'making' ? 'idea' : 'making' }} />
				<Button type="submit" {busy} full variant="quiet" icon="arrow-left">
					Back to {st === 'making' ? 'idea' : 'being made'}
				</Button>
			</form>
		{/if}
		{#if canApprove && st !== 'posted'}
			<form method="POST" action="?/carry" use:enhance={run}>
				<Button type="submit" {busy} full variant="quiet" icon="calendar">Move to next week</Button>
			</form>
		{/if}
		{#if canApprove}
			<form method="POST" action="?/archive" use:enhance={run}>
				<Button type="submit" {busy} full variant="quiet" icon="archive">Take off the board</Button>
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
		gap: var(--s-1);
		justify-items: start;
		margin: 0 0 var(--s-3);
	}
	.note {
		display: grid;
		gap: var(--s-h);
		margin: 0 0 var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		overflow-wrap: anywhere;
	}
	.list {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-3);
		padding: 0;
		list-style: none;
	}
	.list li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.list :global(svg) {
		flex: none;
		margin-top: var(--s-1);
		color: var(--ink2);
	}
	.blocked {
		margin: 0 0 var(--s-3);
		padding: var(--s-3) var(--s-3) var(--s-3) 1.6em;
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.acts {
		display: grid;
		gap: var(--s-2);
	}
	.acts form {
		margin: 0;
	}
	.change {
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
	}
	.step {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		min-height: 44px;
		padding: var(--s-2h) 0;
		cursor: pointer;
	}
	.step input {
		width: 20px;
		height: 20px;
		margin-top: var(--s-h);
		flex: none;
		accent-color: var(--acc);
	}
	.hint {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
