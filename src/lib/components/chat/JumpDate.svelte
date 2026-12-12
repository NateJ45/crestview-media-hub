<script lang="ts">
	// "Jump to date" (build E, DESIGN.md "Chat"): pick a day and read the room from the start of that
	// church day, oldest first, in a sheet. It reads the room through the same JSON door as the room
	// itself (/my/chat/api?room=&from=), so a room the person cannot open gives nothing, and a
	// taken-down or hidden message reads as its calm state word, never its words. Read only: to
	// answer, close the sheet and write in the room.
	import { isDay } from '#lib/chat-hub.js';
	import { STATE_WORDS, type ChatMessage } from '#lib/chat.js';
	import { clock, fullTime } from '#lib/chat-ui.js';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import MessageBody from './MessageBody.svelte';

	let { room }: { room: string } = $props();

	let open = $state(false);
	let day = $state('');
	let busy = $state(false);
	let problem = $state('');
	let messages = $state<ChatMessage[] | null>(null);

	async function go() {
		problem = '';
		if (!isDay(day)) {
			problem = 'Pick a day.';
			return;
		}
		busy = true;
		try {
			const r = await fetch(
				`/my/chat/api?room=${encodeURIComponent(room)}&from=${encodeURIComponent(day)}`
			);
			if (!r.ok) {
				problem = 'That did not load. Try again.';
				return;
			}
			messages = ((await r.json()) as { messages: ChatMessage[] }).messages;
		} finally {
			busy = false;
		}
	}
	// The message list's day line and sticky day pill open this same sheet, on their day.
	$effect(() => {
		const onJump = (e: Event) => {
			const d = (e as CustomEvent<{ day?: string }>).detail?.day;
			messages = null;
			problem = '';
			day = isDay(d) ? d : '';
			open = true;
			if (isDay(d)) void go();
		};
		window.addEventListener('chat-jumpdate', onJump);
		return () => window.removeEventListener('chat-jumpdate', onJump);
	});
	function show() {
		messages = null;
		problem = '';
		open = true;
	}
</script>

<button type="button" class="tool" onclick={show}>Jump to date</button>

<Sheet
	bind:open
	title="Jump to a date"
	subtitle="Read the room from that day on."
	width="default"
	closeLabel="Close"
>
	<form
		class="pick"
		onsubmit={(e) => {
			e.preventDefault();
			void go();
		}}
	>
		<Field label="Day" id="jd-day" type="date" bind:value={day} />
		<Button type="submit" disabled={busy}>Show</Button>
	</form>
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	{#if messages}
		<ol class="list" aria-label="Messages from {day}">
			{#each messages as m (m.id)}
				<li>
					<p class="who">
						<strong>{m.who.split(' ')[0]}</strong>
						<time datetime={m.at} title={fullTime(m.at)}>{clock(m.at)}</time>
					</p>
					{#if m.state === 'shown' && m.body}
						<div class="words"><MessageBody body={m.body} /></div>
					{:else}
						<p class="words quiet">{m.state === 'shown' ? 'Not shown' : STATE_WORDS[m.state]}</p>
					{/if}
				</li>
			{:else}
				<li class="quiet">Nothing was said from that day on.</li>
			{/each}
		</ol>
	{/if}
</Sheet>

<style>
	.tool {
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.tool:hover {
		background: var(--sf2);
	}
	.tool:focus-visible {
		outline: var(--ring-w-3) solid var(--acc);
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	.pick {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
	}
	.pick > :global(:first-child) {
		flex: 1;
		min-width: 10rem;
	}
	.list {
		display: grid;
		gap: var(--s-3);
		margin: var(--s-4) 0 0;
		padding: 0;
		list-style: none;
	}
	.who {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.who strong {
		color: var(--ink);
	}
	.words {
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.problem {
		margin: var(--s-2) 0 0;
		color: var(--ink);
		font-weight: var(--w-semi);
	}
</style>
