<script lang="ts">
	// Who can change a place, and a way to write to them without leaving the page (DESIGN.md "Who to
	// ask"). The message goes to "Ask the leaders" in Chat, the one thread every leader reads; somebody
	// who leads another team gets a button for each of this team's leaders instead. Nothing is emailed,
	// and nothing is sent until Send.
	import { goto } from '$app/navigation';
	import { startDm } from '#lib/chat-dm.js';
	import { ASK_HREF } from '#lib/chat-ui.js';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { sendAction } from '#lib/forms/enhance.js';
	import { expand } from '#lib/motion.js';
	import { askBody, whoWords, type PlaceHelp } from '#lib/place-help.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		label,
		help,
		about,
		first = false,
		onsent
	}: {
		/** The team's name: "AV Team". */
		label: string;
		help: PlaceHelp;
		/** What it is about, the message's first line: "Sound, Sun, Jan 10, Traditional". */
		about: string;
		/** Writing is the one thing to do here, so the field is open from the start. */
		first?: boolean;
		onsent: () => void;
	} = $props();

	const uid = $props.id();
	let writing = $state(false);
	let words = $state('');
	let problem = $state('');
	let busy = $state('');

	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		problem = words.trim() ? '' : 'Write a few words first.';
		if (problem) return document.getElementById(`${uid}-words`)?.focus();
		busy = 'send';
		try {
			await sendAction(
				`${ASK_HREF}?/start`,
				{ body: askBody(about, words) },
				'That did not send. Please try again.'
			);
			words = '';
			onsent();
			toast.show({
				message: 'Sent to the leaders. They answer you in Chat.',
				tone: 'ok',
				link: { label: 'Open Chat', onclick: () => void goto(ASK_HREF) }
			});
		} catch (err) {
			problem = (err as Error).message;
		}
		busy = '';
	}
	async function message(pid: string) {
		if (busy) return;
		busy = pid;
		problem = (await startDm([pid])) ?? '';
		busy = '';
	}
</script>

<div class="ask">
	<p>{whoWords(label, help)}</p>
	{#if help.ask && (first || writing)}
		<form onsubmit={send} transition:expand>
			<Field
				id="{uid}-words"
				type="textarea"
				label="Ask the leaders"
				rows={3}
				bind:value={words}
				error={problem}
				hint="Every leader reads it, and they answer you in Chat. Nothing is emailed."
			/>
			<div><Button type="submit" busy={busy === 'send'}>Send</Button></div>
		</form>
	{:else if help.ask}
		<div>
			<Button variant="secondary" icon="chat" onclick={() => (writing = true)}>
				Ask the leaders
			</Button>
		</div>
	{:else if help.direct.length}
		<div class="to">
			{#each help.direct as d (d.pid)}
				<Button variant="secondary" icon="chat" busy={busy === d.pid} onclick={() => message(d.pid)}>
					Message {d.name}
				</Button>
			{/each}
		</div>
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	{/if}
</div>

<style>
	.ask,
	form {
		display: grid;
		gap: var(--s-3);
	}
	p {
		margin: 0;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.to {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.problem {
		color: var(--bad);
		font-size: var(--t-sm);
	}
</style>
