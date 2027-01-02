<script lang="ts">
	// A new sign-up on "Needs you", answered where it is (drawn by QueueDecision, which fetches it when
	// one is opened): what they asked, Reply, which opens the leader's own mail with a note started, then
	// "I sent it", with Undo. Its buttons go up through `actions`, for the sheet's footer or the pane's foot.
	import type { ActionResult } from '$app/forms';
	import { page } from '$app/state';
	import { busyEnhance, postAction, toastFor } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { firstWord, mayAnswer, replyLink, replyWords } from '#lib/signups.js';
	import { sinceWords } from '#lib/since.js';
	import { StatusChip, WhoCan } from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import type { QueueEnquiry } from './QueueDecision.svelte';
	import SignupFacts from './SignupFacts.svelte';
	import SignupSent from './SignupSent.svelte';

	let {
		enquiry,
		now = 0,
		actions = $bindable([]),
		ondone
	}: {
		enquiry: QueueEnquiry;
		now?: number;
		actions?: Action[];
		/** Answered: the parent closes the sheet or moves on. */
		ondone?: () => void;
	} = $props();

	const uid = $props.id();
	const team = $derived(enquiry.team ?? 'av');
	// A pastor reads along: the hub refuses their answer, so they are told who gives one instead.
	const mine = $derived(mayAnswer(page.data.myRoles ?? [], [team]));
	const note = $derived({ ...enquiry, jobs: enquiry.job, ...enquiry.asked });
	const me = $derived({
		name: String(page.data.rota || page.data.user?.name || '').split(' ')[0],
		team
	});
	const reply = $derived(mine ? replyLink(note, me) : null);
	/** Reply was pressed: "Did you send it?" is asked, and its "I sent it" is the filled button. */
	let replied = $state(false);
	let form = $state<HTMLFormElement>();
	let busy = $state(false);
	let problem = $state('');

	// Who the answer is for, kept from the press: once the hub has it the list has already moved on.
	let sent = { id: '', name: '' };
	const answered = {
		before: () => {
			sent = { id: enquiry.id, name: enquiry.name };
		},
		busy: (b: boolean) => (busy = b),
		after: (result: ActionResult) => {
			if (result.type !== 'success') {
				problem = toastFor(result)?.message ?? 'That did not go through. Please try again.';
				return;
			}
			problem = '';
			const { id, name } = sent;
			ondone?.();
			toast.show({
				message: `${name} has an answer.`,
				tone: 'ok',
				undo: () => postAction('?/enquiryBack', { id })
			});
		}
	};

	$effect(() => {
		const { id } = enquiry;
		actions = [
			...(reply
				? [
						{
							label: reply.by === 'email' ? 'Reply' : 'Text',
							icon: reply.by === 'email' ? ('mail' as const) : ('chat' as const),
							href: reply.href,
							onclick: () => (replied = true),
							secondary: replied
						}
					]
				: []),
			...(mine && !(reply && replied)
				? [
						{
							label: 'They have an answer',
							icon: 'check' as const,
							type: 'submit' as const,
							form: `${uid}-answered`,
							busy
						}
					]
				: []),
			{ label: 'Open Sign-ups', href: `/admin/enquiries?open=${id}` }
		];
	});
</script>

<div class="body">
	<SignupFacts
		contact={enquiry.contact}
		job={enquiry.job}
		question={enquiry.question}
		more={enquiry.when ? [['Waiting', sinceWords(enquiry.when, now || undefined)]] : []}
	/>
	{#if enquiry.emailed === 'sent'}
		<p><StatusChip label="Leaders emailed" tone="ok" icon="check" /></p>
	{:else if enquiry.emailed === 'failed'}
		<p><StatusChip label="Email not sent" tone="warn" icon="alert" /></p>
	{/if}
	{#if mine}
		{#if reply && replied}
			<SignupSent
				first={firstWord(enquiry.name)}
				by={reply.by}
				contact={enquiry.contact}
				note={replyWords(note, me)}
				onsent={() => form?.requestSubmit()}
				onnot={() => (replied = false)}
			/>
		{:else}
			<p class="sub">
				Once you have written to them, say so here. Then the other leaders know, and nobody writes
				twice.
			</p>
		{/if}
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		<form
			id="{uid}-answered"
			method="POST"
			action="?/enquiryDone"
			bind:this={form}
			use:busyEnhance={answered}
		>
			<input type="hidden" name="id" value={enquiry.id} />
		</form>
	{:else}
		<WhoCan can="signUps" {team} about={enquiry.name} />
	{/if}
</div>

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	p {
		margin: 0;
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
	form {
		display: none;
	}
</style>
