<script lang="ts">
	// The hub's Feedback sheet: what you were doing, what happened or would help, one of three
	// kinds, "this is about Sunday's service", and the page you are on (sent by itself). Posts
	// to /feedback; saved in the hub only, nothing is emailed. What you typed stays until it
	// has been sent. Send and Cancel live in the Sheet footer (docked, above the keyboard); Send is
	// tied to the form by its `form` attribute. The three kinds are choice chips (icon, word, a
	// tick when chosen). docs/DESIGN.md "Feedback sheet".
	import { page } from '$app/state';
	import { Button, Chip, ChipRow, Field, Sheet } from '../ui/index.js';
	import { DOING_MAX, FEEDBACK_KINDS, MESSAGE_MAX, isFeedbackKind } from '#lib/feedback.js';
	import { clearDraft, keepDraft } from '#lib/form-draft.js';
	import { NETWORK_WORDS } from '#lib/forms/enhance.js';
	import { rise } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import { feedback } from './feedback-state.svelte.js';

	let doing = $state('');
	let message = $state('');
	let kind = $state('');
	let sunday = $state(false);
	let busy = $state(false);
	let problem = $state('');

	// A "Suggest a fix" link can start the sheet with a kind and a first line. Words already typed win.
	$effect(() => {
		if (!feedback.open || !feedback.prefill) return;
		const { kind: k, doing: d } = feedback.prefill;
		feedback.prefill = null;
		if (!kind && k && isFeedbackKind(k)) kind = k;
		if (!doing.trim() && d) doing = d.slice(0, DOING_MAX);
	});

	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		if (!kind) return (problem = 'Pick one: something broke, confusing, or an idea.');
		if (!message.trim()) return (problem = 'Say what happened, or what would help.');
		busy = true;
		problem = '';
		try {
			const res = await fetch('/feedback', {
				method: 'POST',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify({ doing, message, kind, sunday, path: page.url.pathname })
			});
			const data = (await res.json().catch(() => null)) as {
				ok?: boolean;
				message?: string;
			} | null;
			if (!res.ok || !data?.ok) {
				problem = data?.message ?? 'That did not send. Please try again.';
				return;
			}
			toast.show({ message: data.message ?? 'Sent.', tone: 'ok' });
			clearDraft(page.data.draftOwner, 'feedback');
			doing = message = kind = '';
			sunday = false;
			feedback.open = false;
		} catch {
			problem = NETWORK_WORDS;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet bind:open={feedback.open} title="Feedback">
	<form
		class="fb"
		id="feedback-form"
		onsubmit={send}
		use:keepDraft={{ name: 'feedback', owner: page.data.draftOwner }}
		novalidate
	>
		<p class="intro">About the hub. Nothing here is emailed.</p>
		<fieldset>
			<legend>What kind?</legend>
			<ChipRow label="What kind?" wrap>
				{#each FEEDBACK_KINDS as k (k.id)}
					<Chip
						label={k.label}
						icon={k.icon}
						selected={kind === k.id}
						onclick={() => (kind = k.id)}
					/>
				{/each}
			</ChipRow>
		</fieldset>
		<Field
			id="fb-doing"
			name="doing"
			label="What were you doing?"
			bind:value={doing}
			maxlength={DOING_MAX}
			autocomplete="off"
		/>
		<Field
			type="textarea"
			rows={4}
			id="fb-message"
			name="message"
			label="What happened or what would help?"
			bind:value={message}
			maxlength={MESSAGE_MAX}
		/>
		<p class="who">The leaders read this. It is not shared with the team.</p>
		<Field
			type="checkbox"
			id="fb-sunday"
			label="This is about Sunday's service"
			bind:checked={sunday}
		/>
		<p class="intro">Sent with it: the page you are on ({page.url.pathname}).</p>
		{#if problem}<p class="problem" role="alert" in:rise>{problem}</p>{/if}
	</form>
	{#snippet footer()}
		<Button variant="quiet" onclick={() => (feedback.open = false)}>Cancel</Button>
		<Button type="submit" form="feedback-form" icon="check" {busy}>Send</Button>
	{/snippet}
</Sheet>

<style>
	.fb {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	p,
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		padding: 0;
		margin-bottom: var(--s-2);
		font-weight: var(--w-semi);
	}
	.intro {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	/* Who reads it, said under the box at 13px. */
	.who {
		margin-top: calc(var(--s-1) * -1);
		color: var(--ink3);
		font-size: var(--t-xs);
		line-height: var(--lh-snug);
	}
	.problem {
		color: var(--bad);
		font-weight: var(--w-semi);
	}
</style>
