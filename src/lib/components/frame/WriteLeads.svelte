<script lang="ts">
	// The note to whoever can (docs/DESIGN.md "Who can"), opened by `writeToLeads`, which puts it on the
	// page once. It says who can and who will read it before anything is typed. Most people's goes to their
	// own "Ask the leaders" conversation, which every leader reads together; a leader's goes to the
	// team's leaders as a direct message. The quick words only fill the field, and nothing is sent until
	// Send. Where chat is not open to the reader it still says who can, and where to find them.
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Button, Chip, ChipRow, Field, Sheet } from '#lib/components/ui/index.js';
	import { can } from '#lib/capabilities.js';
	import { MAX_BODY } from '#lib/chat.js';
	import { sendTo } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		leadNames,
		mayWrite,
		namesInWords,
		noteBody,
		whoCanParts,
		WHO_CAN,
		writeTeam
	} from '#lib/who-can.js';
	import { writeLeads, type LeadNote } from '#lib/write-leads.svelte.js';

	// Kept while the sheet slides away. Read, never copied in an effect: the sheet gives the field its
	// first focus as it opens, so the field has to be there by then.
	let kept: LeadNote = { can: 'on', team: 'av', about: '', link: '', from: null };
	const note = $derived((kept = writeLeads.note ?? kept));
	let words = $state('');
	let problem = $state('');
	let busy = $state(false);
	$effect.pre(() => {
		if (writeLeads.note) words = problem = '';
	});

	const who = $derived(page.data.whoLeads);
	const says = $derived(whoCanParts(note.team, note.can, who));
	const open = $derived(mayWrite(note.team, note.can, who));
	const names = $derived(namesInWords(leadNames(note.team, note.can, who)) || 'the leaders');
	const direct = $derived(who?.write === 'direct');
	const title = $derived(
		!open ? 'Who can change this' : direct ? `Write to ${names}` : 'Ask the leaders'
	);
	const link = $derived(note.link && page.url.origin + note.link);
	const room = $derived(MAX_BODY - noteBody(note.about, '', link).length);

	const starts = $derived<readonly string[]>(WHO_CAN[note.can].starts);
	const start = $derived(starts.find((s) => words.startsWith(s)) ?? '');
	/** The chip's words go in front of whatever is typed, in place of another chip's. */
	function begin(s: string) {
		const typed = words.slice(start.length).trim();
		words = s === start ? typed : typed || s.endsWith(':') ? `${s} ${typed}` : s;
		// A whole sentence can go as it is: no keyboard over it on a phone.
		if (s.endsWith(':')) document.getElementById('lead-note')?.focus();
	}

	const close = () => (writeLeads.note = null);
	afterNavigate(close);
	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		problem = words.trim() ? '' : 'Write a few words first.';
		if (problem) return void document.getElementById('lead-note')?.focus();
		busy = true;
		try {
			const body = noteBody(note.about, words, link);
			const to = await sendTo(
				direct ? '/my/chat/dm?/lead' : '/my/chat/ask?/start',
				direct ? { team: writeTeam(note.team, note.can, who), body } : { body },
				'That did not send. Please try again.'
			);
			words = '';
			close();
			toast.show({
				message: `Sent to ${direct ? names : 'the leaders'}. The answer comes in Chat.`,
				tone: 'ok',
				link: to ? { label: 'Open', onclick: () => void goto(to) } : undefined
			});
		} catch (e) {
			problem = (e as Error).message;
		}
		busy = false;
	}
</script>

{#snippet foot()}
	<Button type="submit" form="lead-note-form" {busy} busyLabel="Sending">Send</Button>
{/snippet}

<Sheet
	bind:open={() => !!writeLeads.note, (v) => !v && close()}
	{title}
	from={note.from}
	dirty={open && !!words.trim() && words.trim() !== start}
	ondiscard={() => (words = '')}
	footer={open ? foot : undefined}
>
	<div class="note">
		<p>
			{says.says}
			{#if says.names}<strong>{says.names}</strong>{says.after}{/if}
		</p>
		{#if open}
			<form id="lead-note-form" onsubmit={send}>
				{#if note.about}<p class="about"><span>About</span> {note.about}</p>{/if}
				<ChipRow label="Ways to start" wrap>
					{#each starts as s (s)}
						<Chip label={s.replace(/:$/, '')} selected={s === start} onclick={() => begin(s)} />
					{/each}
				</ChipRow>
				<Field
					id="lead-note"
					type="textarea"
					label="Your note"
					data-autofocus
					rows={3}
					maxlength={room}
					bind:value={words}
					error={problem}
					hint={direct
						? `It goes to ${names} in Chat.`
						: 'Every leader reads it together. Nothing is emailed: the answer comes here, in Chat.'}
				/>
			</form>
		{:else if can(page.data.myRoles, 'team.directory')}
			<p>
				Their cards on <a href="/my/team/people?team={note.team}">People</a> say how to reach them.
			</p>
		{/if}
	</div>
</Sheet>

<style>
	.note,
	form {
		display: grid;
		gap: var(--s-4);
	}
	p {
		margin: 0;
		color: var(--ink);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	strong {
		font-weight: var(--w-semi);
	}
	.about span {
		color: var(--ink2);
	}
</style>
