<script lang="ts">
	// The body of the youth OK-to-post list (`/my/social/ok-list`; docs/REFERENCE.md "Youth account",
	// DESIGN.md "Social desk"). The live list on the left, Add someone on the right, the ended entries
	// under the live list. A first name and the hub's reference only: no surname, contact details or birthday.
	// Ending needs a reason and never deletes. Youth approvers change it; everyone else who can
	// open the page only reads it.
	import { enhance, type SubmitFunction } from '$app/forms';
	import Notice from '#lib/components/content/Notice.svelte';
	import { Button, Card, EmptyState, Field, Hidden } from '#lib/components/ui/index.js';
	import { endWords } from '#lib/youth-ok.js';

	interface Entry {
		id: string;
		firstName: string;
		by: string;
		at: string;
	}
	interface Props {
		live: (Entry & { posts: number })[];
		ended: (Entry & { reason: string | null })[];
		canManage: boolean;
		reasons: readonly { key: string; label: string }[];
		nameMax: number;
		message: string | null;
		added: { firstName: string; id: string } | null;
	}
	let { live, ended, canManage, reasons, nameMax, message, added }: Props = $props();

	let firstName = $state('');
	let confirm = $state(false);
	let ending = $state<string | null>(null);
	let reason = $state('');
	let busy = $state(false);

	const run: SubmitFunction = () => {
		busy = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			busy = false;
			if (result.type === 'success') {
				firstName = '';
				confirm = false;
				ending = null;
				reason = '';
			}
		};
	};
	const when = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	const posts = (n: number) =>
		n === 0 ? 'Not in a post yet' : n === 1 ? 'In 1 post' : `In ${n} posts`;
</script>

{#if message}<Notice bad>{message}</Notice>{/if}
{#if added}
	<Notice>
		{added.firstName} is on the list as {added.id}. Write {added.id} on their permission form.
	</Notice>
{/if}

<div class="grid">
	<div class="side">
		<Card title="On the list" titleId="ok-live" sem="social-youth" level={2}>
			{#if live.length === 0}
				<EmptyState title="Nobody yet" icon="user" compact>
					Add a young person here once their guardian's permission form is on file. Until then, keep
					their face out of youth posts.
				</EmptyState>
			{:else}
				<ul class="rows" aria-labelledby="ok-live">
					{#each live as e (e.id)}
						<li class="row">
							<div class="who">
								<strong>{e.firstName}</strong>
								<span class="ref">{e.id}</span>
								<span class="meta">Added by {e.by}, {when(e.at)}. {posts(e.posts)}.</span>
							</div>
							{#if canManage}
								{#if ending === e.id}
									<form method="POST" action="?/end" use:enhance={run} class="end">
										<Hidden fields={{ id: e.id }} />
										<Field
											label="Why it ends"
											id="ok-reason-{e.id}"
											name="reason"
											type="select"
											bind:value={reason}
											options={[
												{ value: '', label: 'Pick why' },
												...reasons.map((r) => ({ value: r.key, label: r.label }))
											]}
										/>
										<div class="acts">
											<Button type="submit" {busy} variant="secondary" disabled={!reason}>
												End it
											</Button>
											<Button
												type="button"
												variant="quiet"
												onclick={() => ((ending = null), (reason = ''))}
											>
												Keep
											</Button>
										</div>
									</form>
								{:else}
									<Button
										type="button"
										variant="secondary"
										size="sm"
										aria-label="End {e.firstName} ({e.id})"
										onclick={() => ((ending = e.id), (reason = ''))}
									>
										End
									</Button>
								{/if}
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</Card>

		{#if ended.length}
			<Card title="Ended" titleId="ok-ended" sem="social-youth" level={2}>
				<ul class="rows" aria-labelledby="ok-ended">
					{#each ended as e (e.id)}
						<li class="row">
							<div class="who">
								<strong>{e.firstName}</strong>
								<span class="ref">{e.id}</span>
								<span class="meta">{endWords(e.reason) || 'Ended'}. {e.by}, {when(e.at)}.</span>
							</div>
						</li>
					{/each}
				</ul>
			</Card>
		{/if}
	</div>

	<div class="side">
		{#if canManage}
			<Card title="Add someone" titleId="ok-add" sem="social-youth" level={2}>
				<form method="POST" action="?/add" use:enhance={run} class="stack">
					<Field
						label="First name"
						id="ok-name"
						name="firstName"
						bind:value={firstName}
						max={nameMax}
						autocomplete="off"
						hint="First name only. No surname, phone, email or birthday: those stay with the youth leader."
					/>
					<Field
						type="checkbox"
						id="ok-confirm"
						name="confirm"
						bind:checked={confirm}
						label="A parent or guardian's permission form is on file for them."
					/>
					<Button type="submit" {busy} full icon="plus" disabled={!firstName.trim() || !confirm}>
						Add to the list
					</Button>
					<p class="quiet">
						The hub gives them a reference like Y-7KQ3. Write it on the form so the two match.
					</p>
				</form>
			</Card>
		{:else}
			<Card title="Who changes it" titleId="ok-who" sem="social-youth" level={2}>
				<p class="quiet">Youth approvers add and end entries. You can see the list.</p>
			</Card>
		{/if}
	</div>
</div>

<style>
	.grid {
		display: grid;
		gap: var(--gutter);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: minmax(0, 3fr) minmax(300px, 2fr);
		}
	}
	.side {
		display: grid;
		gap: var(--gutter);
	}
	.rows {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) 0;
		border-top: 1px solid var(--ln);
	}
	.row:first-child {
		border-top: 0;
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-h) var(--s-2);
		min-width: 0;
	}
	.ref {
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
		letter-spacing: var(--track-caps);
		color: var(--ink2);
	}
	.meta {
		flex-basis: 100%;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.end {
		display: grid;
		gap: var(--s-2);
		flex-basis: 100%;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
