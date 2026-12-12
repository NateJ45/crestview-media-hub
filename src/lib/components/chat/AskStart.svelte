<script lang="ts">
	// "Ask the leaders" before the first message (/my/chat/ask; docs/REFERENCE.md "Team chat", DESIGN.md "Chat").
	// Who reads it is said first, in plain words; the chips only fill the field. Sending makes the
	// thread and opens it. Nothing is emailed or pushed: leaders see it in the hub ("Needs you" and the rail).
	import { enhance } from '$app/forms';
	import { ASK_SEEN_BY, MAX_BODY, promptDraft } from '#lib/chat.js';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/ui/IconButton.svelte';
	import Button from '#lib/components/ui/Button.svelte';

	let {
		prompts,
		body = '',
		message = null
	}: {
		/** Words that only fill the field. */
		prompts: string[];
		/** What was typed, after a refused send. */
		body?: string;
		/** Why a send was refused. */
		message?: string | null;
	} = $props();
	// svelte-ignore state_referenced_locally
	let text = $state(body);
	let busy = $state(false);
	let field = $state<HTMLTextAreaElement>();

	function fill(words: string) {
		text = words;
		queueMicrotask(() => field?.focus());
	}
</script>

<section class="ask" aria-labelledby="ask-h">
	<header class="head">
		<span class="back">
			<IconButton icon="arrow-left" label="Back to rooms" href="/my/chat" />
		</span>
		<h1 id="ask-h">Ask the leaders</h1>
	</header>

	<div class="body">
		<div class="card">
			<span class="badge" aria-hidden="true"><Icon name="lock" size={22} /></span>
			<h2>Something you would rather not say in a room?</h2>
			<p class="seen">{ASK_SEEN_BY}</p>
			<ul class="facts">
				<li>
					<Icon name="team" size={16} /> Every leader sees it together, so someone always answers.
				</li>
				<li>
					<Icon name="check" size={16} /> Nobody else on the team can read it or find it in search.
				</li>
				<li>
					<Icon name="clock" size={16} /> Nothing is emailed. A leader replies here when they can.
				</li>
			</ul>

			<ul class="ideas" aria-label="Ways to start">
				{#each prompts as p (p)}
					<li>
						<button type="button" class="idea" onclick={() => fill(promptDraft(p))}>{p}</button>
					</li>
				{/each}
			</ul>

			<form
				method="POST"
				action="?/start"
				class="compose"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update({ reset: false });
						busy = false;
					};
				}}
			>
				<label class="visually-hidden" for="ask-body">Your message to the leaders</label>
				<textarea
					id="ask-body"
					name="body"
					bind:this={field}
					bind:value={text}
					rows="4"
					maxlength={MAX_BODY}
					placeholder="Write to the leaders"
					data-tour="chat-ask-field"></textarea>
				<div class="foot">
					<p class="note" role={message ? 'alert' : undefined}>
						{message ?? 'You can add more, or a picture, once it is sent.'}
					</p>
					<Button type="submit" icon="arrow-right" disabled={!text.trim()} {busy}>Send</Button>
				</div>
			</form>
		</div>
	</div>
</section>

<style>
	.ask {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}
	.head {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the heading, as rooms */
	}
	.back {
		display: inline-flex;
	}
	h1 {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: var(--s-6) var(--s-4);
	}
	.card {
		display: grid;
		gap: var(--s-3);
		max-width: 34rem;
		margin: 0 auto;
	}
	.badge {
		display: inline-grid;
		place-items: center;
		width: var(--s-10);
		height: var(--s-10);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.seen {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-base);
		line-height: var(--lh-body);
	}
	.facts {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf2);
		list-style: none;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.facts li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.facts :global(svg) {
		flex: none;
		margin-top: var(--s-h);
	}
	.ideas {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.idea {
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--card);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
		transition: box-shadow var(--dur-1) var(--ease-out);
	}
	.idea:hover {
		box-shadow: var(--ring-acc);
	}
	.idea:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the chip */
	}
	.compose {
		display: grid;
		gap: var(--s-2);
	}
	textarea {
		width: 100%;
		box-sizing: border-box;
		min-height: 7rem;
		padding: var(--s-3);
		border: 1px solid var(--ink3); /* raw-ok: the field edge, as every kit input */
		border-radius: var(--r-lg);
		background: var(--card);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		line-height: var(--lh-body);
		resize: vertical;
	}
	textarea:focus-visible {
		border-color: var(--acc);
		outline: 2px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the field */
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.note {
		flex: 1;
		min-width: 12rem;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (pointer: coarse) {
		.idea {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.idea {
			transition: none;
		}
	}
	@media (min-width: 1024px) {
		.back {
			display: none;
		}
	}
</style>
