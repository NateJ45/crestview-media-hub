<script lang="ts">
	// "Email my leader" (docs/REFERENCE.md "Email my leader"): the person's own short note about a date
	// they are on. It says who it goes to, by first name and role, before Send, and nothing is sent
	// until Send is pressed. What it shows is read when it opens, so My Schedule loads no more than
	// before. The form's own id goes with it, so two presses send one email.
	import { tick } from 'svelte';
	import { Button, Field, LoadProblem, Sheet, Skeleton } from '#lib/components/ui/index.js';
	import { readPart } from '#lib/time-limit.js';
	import { NOTE_MAX, toWords, type NoteForm } from '#lib/leader-note.js';
	import { shortDate } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';

	let { open = $bindable(false), date = '' }: { open?: boolean; date?: string } = $props();

	let form = $state.raw<NoteForm | null>(null);
	let problem = $state('');
	let error = $state('');
	let busy = $state(false);
	let about = $state('');
	let words = $state('');
	let id = '';

	const picked = $derived(form?.about.find((a) => a.key === about));

	$effect(() => {
		if (open) void load(date);
	});
	async function load(day: string) {
		id = crypto.randomUUID();
		form = null;
		problem = error = '';
		try {
			form = await readPart<NoteForm>('/my/email-leader');
		} catch {
			problem = 'That did not load. Check your connection.';
			return;
		}
		about = (form.about.find((a) => a.date === day) ?? form.about[0])?.key ?? '';
	}

	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		error = words.trim() ? '' : 'Write a few words first.';
		if (error) {
			await tick();
			document.getElementById('leader-note')?.focus();
			return;
		}
		busy = true;
		try {
			const r = await fetch('/my/email-leader', {
				method: 'POST',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify({ id, about, words })
			});
			const said = (await r.json()) as { ok?: boolean; message?: string };
			if (said.ok) {
				words = '';
				open = false;
				toast.show({ message: said.message ?? 'Sent.', tone: 'ok' });
			} else error = said.message ?? 'That did not send. Please try again.';
		} catch {
			// It may have gone: the same id again never sends a second one.
			error = 'No answer from the hub. Press Send again: it will not send twice.';
		}
		busy = false;
	}
</script>

<Sheet bind:open title="Email my leader">
	{#if problem}
		<LoadProblem words={problem} retry={() => load(date)} />
	{:else if form?.off}
		<p class="say" role="status">{form.off}</p>
	{:else if !form}
		<Skeleton variant="block" height={160} delay={0} label="Getting this ready" />
	{:else if !picked}
		<p class="say" role="status">There is no date ahead of you with a leader the hub can email.</p>
	{:else}
		<form onsubmit={send}>
			{#if form.about.length > 1}
				<Field
					id="leader-about"
					type="select"
					label="About"
					bind:value={about}
					options={form.about.map((a) => ({
						value: a.key,
						label: `${shortDate(a.date)}: ${a.what}`
					}))}
				/>
			{:else}
				<p class="say"><b>{shortDate(picked.date)}</b> {picked.what}</p>
			{/if}
			<p class="to" aria-live="polite">
				<span class="k">Goes to</span>
				{toWords(picked.leaders)}
			</p>
			<Field
				id="leader-note"
				type="textarea"
				label="Your note"
				rows={4}
				max={NOTE_MAX}
				maxlength={NOTE_MAX}
				bind:value={words}
				{error}
				hint={form.guardian
					? 'They can answer your parent or guardian by email.'
					: 'They can answer you by email.'}
			/>
			<div class="btns">
				<Button variant="quiet" type="button" onclick={() => (open = false)}>Cancel</Button>
				<Button type="submit" {busy}>Send</Button>
			</div>
		</form>
	{/if}
</Sheet>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.say,
	.to {
		margin: 0;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.k {
		color: var(--ink2);
	}
	.btns {
		display: flex;
		justify-content: flex-end;
		gap: var(--s-2);
	}
</style>
