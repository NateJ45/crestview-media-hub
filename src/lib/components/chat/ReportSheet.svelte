<script lang="ts">
	// "Report to the leaders" (team chat step 4, DESIGN.md "Chat"): one calm sheet for any message
	// that is not the reader's own, in a room or a thread. A quote of the message, who will see the
	// report (the leaders only, never the writer or the team), an optional short reason, then Send.
	// After it is sent the same sheet says so and offers Done; nothing changes in the room, nothing
	// is emailed or pushed. Attention words beside the flag icon, never red. The parent passes
	// `send`, which goes through its own JSON door (`Feed.report` or the thread's `post`).
	import { MAX_REASON, snippetOf } from '#lib/chat.js';
	import type { ReportResult } from '#lib/chat-client.svelte.js';
	import { rise } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';

	let {
		open = $bindable(false),
		message,
		send
	}: {
		open?: boolean;
		/** The message being reported: its words and the writer's first name, as the room shows them. */
		message: { id: number; who: string; body: string } | null;
		send: (id: number, reason: string) => Promise<ReportResult>;
	} = $props();

	const uid = $props.id();
	let reason = $state('');
	let busy = $state(false);
	let done = $state<ReportResult | null>(null);
	let problem = $state('');

	// A fresh sheet for each message.
	let lastId: number | null = null;
	$effect(() => {
		const id = message?.id ?? null;
		if (open && id !== lastId) {
			lastId = id;
			reason = '';
			done = null;
			problem = '';
		}
		if (!open) lastId = null;
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (!message || busy) return;
		busy = true;
		problem = '';
		const r = await send(message.id, reason);
		busy = false;
		if (r.ok) done = r;
		else problem = r.message;
	}
</script>

<Sheet bind:open title="Report to the leaders" width="narrow" closeLabel="Close">
	{#if message}
		{#if done}
			<div class="done" in:rise>
				<span class="mark" aria-hidden="true"><Icon name="check" size={22} /></span>
				<p class="lead" role="status">{done.message}</p>
				<p class="sub">
					A leader will look at it. Nothing has changed in the conversation, and nobody else is
					told.
				</p>
			</div>
		{:else}
			<form id="{uid}-report" class="form" onsubmit={submit}>
				<figure class="quote">
					<figcaption>{message.who} wrote</figcaption>
					<blockquote>{snippetOf(message.body, 280)}</blockquote>
				</figure>
				<p class="who">
					<Icon name="flag" size={16} />
					<span>
						Only the leaders see a report and who sent it. The writer and the team are not told.
					</span>
				</p>
				<Field
					type="textarea"
					label="What is wrong with it?"
					id="{uid}-reason"
					optional
					hint="A few words help the leaders. You can leave it empty."
					max={MAX_REASON}
					rows={3}
					bind:value={reason}
				/>
				{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
			</form>
		{/if}
	{/if}
	{#snippet footer()}
		{#if done}
			<Button variant="primary" onclick={() => (open = false)}>Done</Button>
		{:else}
			<Button variant="quiet" onclick={() => (open = false)}>Cancel</Button>
			<Button variant="primary" icon="flag" type="submit" form="{uid}-report" {busy}>
				Send to the leaders
			</Button>
		{/if}
	{/snippet}
</Sheet>

<style>
	.form,
	.done {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	p {
		margin: 0;
	}
	.quote {
		margin: 0;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		border-inline-start: var(--ring-w-3) solid var(--ln2);
	}
	.quote figcaption {
		font-size: var(--t-sm);
		color: var(--ink3);
		margin-block-end: var(--s-1);
	}
	.quote blockquote {
		margin: 0;
		color: var(--ink);
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.who {
		display: flex;
		gap: var(--s-2);
		align-items: flex-start;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.who :global(svg) {
		flex: none;
		margin-block-start: var(--s-h);
		color: var(--warn);
	}
	.done {
		align-items: flex-start;
	}
	.mark {
		display: inline-grid;
		place-items: center;
		inline-size: var(--tap);
		block-size: var(--tap);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink);
	}
	.lead {
		font-weight: var(--w-semi);
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.problem {
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
</style>
