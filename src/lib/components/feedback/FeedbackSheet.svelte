<script lang="ts">
	// The hub's Feedback sheet: what you were doing, what happened or would help, one of three
	// kinds, "this is about Sunday's service", and the page you are on (sent by itself). Posts
	// to /feedback; saved in the hub only, nothing is emailed. What you typed stays until it
	// has been sent. docs/DESIGN.md "Feedback sheet".
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import { Button, Field, Sheet } from '../ui/index.js';
	import { DOING_MAX, FEEDBACK_KINDS, MESSAGE_MAX, isFeedbackKind } from '#lib/feedback.js';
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
	<form class="fb" onsubmit={send} novalidate>
		<p class="intro">About the hub. The leaders read it here; no email is sent.</p>
		<fieldset>
			<legend>What kind?</legend>
			<div class="kinds">
				{#each FEEDBACK_KINDS as k (k.id)}
					<label class:on={kind === k.id}>
						<input type="radio" name="kind" value={k.id} bind:group={kind} />
						<Icon name={k.icon} size={20} />
						<span>{k.label}</span>
						<span class="tick" aria-hidden="true">
							{#if kind === k.id}<Icon name="check" size={16} stroke={3} />{/if}
						</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<Field
			id="fb-doing"
			label="What were you doing?"
			bind:value={doing}
			maxlength={DOING_MAX}
			autocomplete="off"
		/>
		<Field
			type="textarea"
			rows={4}
			id="fb-message"
			label="What happened or what would help?"
			bind:value={message}
			maxlength={MESSAGE_MAX}
		/>
		<Field
			type="checkbox"
			id="fb-sunday"
			label="This is about Sunday's service"
			bind:checked={sunday}
		/>
		<p class="intro">Sent with it: the page you are on ({page.url.pathname}).</p>
		{#if problem}<p class="problem" role="alert" in:rise>{problem}</p>{/if}
		<div class="go">
			<Button type="submit" icon="check" {busy}>Send</Button>
			<Button type="button" variant="secondary" onclick={() => (feedback.open = false)}>
				Close
			</Button>
		</div>
	</form>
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
	.kinds {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
		gap: var(--s-2);
	}
	label {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h-lg);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	label.on {
		border-color: var(--acc);
		background: var(--accbg);
		color: var(--acc);
	}
	label:focus-within {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	input[type='radio'] {
		position: absolute;
		opacity: 0;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		cursor: pointer;
	}
	.tick {
		display: grid;
		place-items: center;
		width: 16px;
		margin-left: auto;
	}
	.problem {
		color: var(--bad);
		font-weight: var(--w-semi);
	}
	.go {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
</style>
