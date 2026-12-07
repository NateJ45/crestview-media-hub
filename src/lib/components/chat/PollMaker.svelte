<script lang="ts">
	// Make a poll from the + sheet (build A2, DESIGN.md "Polls"): the question, two to ten options
	// (a new row appears as the last one is filled), when it closes (an hour to a week), and two
	// choices: hide the counts until it closes, and let people suggest an option. Under it, the
	// room's polls so far (the poll list), each linking to its message. The hub checks it all again.
	import {
		MAX_OPTION,
		MAX_OPTIONS,
		MAX_QUESTION,
		POLL_CLOSES,
		POLL_WORDS,
		closesWords,
		cleanPoll,
		type PollInput
	} from '#lib/chat-poll.js';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';

	let {
		open = $bindable(false),
		room,
		onmake
	}: {
		open?: boolean;
		room: string;
		/** Send the poll; resolves to null or calm words. */
		onmake: (poll: PollInput) => Promise<string | null>;
	} = $props();

	const uid = $props.id();
	let question = $state('');
	let options = $state(['', '']);
	let hours = $state(24);
	let hideResults = $state(false);
	let suggest = $state(false);
	let problem = $state('');
	// A refusal goes as soon as the poll it was about is changed.
	$effect(() => {
		void [question, options.join('|'), hours];
		problem = '';
	});
	let busy = $state(false);
	let list = $state<
		| {
				id: number;
				question: string;
				closed: boolean;
				closesAt: string;
				voters: number;
				root: number | null;
		  }[]
		| null
	>(null);

	$effect(() => {
		if (!open || !room) return;
		problem = '';
		void fetch(`/my/chat/api?room=${encodeURIComponent(room)}&polls=1`, {
			headers: { accept: 'application/json' }
		})
			.then((r) => (r.ok ? (r.json() as Promise<{ polls?: NonNullable<typeof list> }>) : null))
			.then((d) => (list = d?.polls ?? []))
			.catch(() => (list = []));
	});

	function typed(i: number) {
		// A fresh empty row appears once the last one has words, up to ten.
		if (i === options.length - 1 && options[i].trim() && options.length < MAX_OPTIONS)
			options = [...options, ''];
	}
	function drop(i: number) {
		options = options.filter((_, n) => n !== i);
		if (options.length < 2) options = [...options, ''];
	}

	async function make(e: SubmitEvent) {
		e.preventDefault();
		const input = { question, options, hours, hideResults, suggest };
		const c = cleanPoll(input);
		if (!c.ok) {
			problem = POLL_WORDS[c.problem];
			return;
		}
		busy = true;
		const r = await onmake(c.poll);
		busy = false;
		if (r) {
			problem = r;
			return;
		}
		question = '';
		options = ['', ''];
		hideResults = false;
		suggest = false;
		open = false;
	}
</script>

<Sheet bind:open title="Make a poll" closeLabel="Close">
	<form class="maker" id="{uid}-f" onsubmit={make}>
		<div class="field">
			<label for="{uid}-q">Question</label>
			<input
				id="{uid}-q"
				bind:value={question}
				maxlength={MAX_QUESTION}
				placeholder="What should we ask?"
				autocomplete="off"
			/>
		</div>
		<fieldset class="field">
			<legend>Options</legend>
			{#each options as _, i (i)}
				<div class="opt">
					<label class="visually-hidden" for="{uid}-o{i}">Option {i + 1}</label>
					<input
						id="{uid}-o{i}"
						bind:value={options[i]}
						maxlength={MAX_OPTION}
						placeholder="Option {i + 1}"
						autocomplete="off"
						oninput={() => typed(i)}
					/>
					{#if options.length > 2}
						<button
							type="button"
							class="drop"
							aria-label="Remove option {i + 1}"
							onclick={() => drop(i)}
						>
							Remove
						</button>
					{/if}
				</div>
			{/each}
		</fieldset>
		<div class="field">
			<label for="{uid}-c">Closes</label>
			<select id="{uid}-c" bind:value={hours}>
				{#each POLL_CLOSES as c (c.hours)}<option value={c.hours}>{c.label}</option>{/each}
			</select>
		</div>
		<label class="check">
			<input type="checkbox" bind:checked={hideResults} />
			<span>Hide the results until it closes</span>
		</label>
		<label class="check">
			<input type="checkbox" bind:checked={suggest} />
			<span>Let people suggest an option</span>
		</label>
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		<Button type="submit" icon="poll" {busy}>Post the poll</Button>
	</form>
	{#if list?.length}
		<section class="list" aria-labelledby="{uid}-l">
			<h3 id="{uid}-l">Polls in this room</h3>
			<ul>
				{#each list as p (p.id)}
					<li>
						{#if p.root === null}
							<a href="#m{p.id}" onclick={() => (open = false)}>{p.question}</a>
						{:else}
							<span>{p.question} <span class="meta">(in a thread)</span></span>
						{/if}
						<span class="meta">
							{closesWords(p.closesAt, p.closed)} · {p.voters}
							{p.voters === 1 ? 'vote' : 'votes'}
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</Sheet>

<style>
	.maker {
		display: grid;
		gap: var(--s-3);
	}
	.field {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	label,
	legend {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	legend {
		margin-bottom: var(--s-1);
	}
	input:not([type='checkbox']),
	select {
		width: 100%;
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: inset 0 0 0 1px var(--ctl); /* raw-ok: the field's hairline boundary, as every kit field */
		color: var(--ink);
		font: inherit;
	}
	.opt {
		display: flex;
		gap: var(--s-1);
	}
	.drop {
		flex: none;
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		font-weight: var(--w-regular);
	}
	.check input {
		width: var(--s-4);
		height: var(--s-4);
		accent-color: var(--acc);
	}
	.problem {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.list {
		display: grid;
		gap: var(--s-1);
		margin-top: var(--s-5);
	}
	.list h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.list ul {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.list li {
		display: grid;
	}
	.list a {
		color: var(--acc);
		font-weight: var(--w-medium);
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	input:focus-visible,
	select:focus-visible,
	.drop:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
</style>
