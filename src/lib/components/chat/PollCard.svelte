<script lang="ts">
	// A poll in a message (build A2, DESIGN.md "Polls"). The words above are the question. Each option
	// is one button (pressed = your vote; press again to take it back), with a bar for its share,
	// its count and up to a few first names. While the maker hides the counts, the buttons still
	// show your own pick and the line says how many have voted. "Suggest an option" when allowed;
	// the maker or a leader may close it early. Calm words, never a countdown or a ranking.
	import { closesWords, share, type PollView } from '#lib/chat-poll.js';
	import Icon from '../Icon.svelte';

	let {
		poll,
		onvote,
		onsuggest,
		onclose
	}: {
		poll: PollView;
		onvote: (option: number | null) => Promise<string | null>;
		onsuggest: (label: string) => Promise<string | null>;
		onclose: () => Promise<string | null>;
	} = $props();

	const uid = $props.id();
	let busy = $state(false);
	let note = $state('');
	let adding = $state(false);
	let label = $state('');

	const shown = $derived(!poll.hideResults || poll.closed);
	const mine = $derived(poll.options.find((o) => o.mine)?.id ?? null);

	async function run(p: Promise<string | null>) {
		busy = true;
		note = (await p) ?? '';
		busy = false;
	}
	function pick(id: number) {
		if (!poll.mayVote || busy) return;
		void run(onvote(mine === id ? null : id));
	}
	async function suggest(e: SubmitEvent) {
		e.preventDefault();
		if (!label.trim()) return;
		busy = true;
		const r = await onsuggest(label.trim());
		busy = false;
		note = r ?? '';
		if (!r) {
			label = '';
			adding = false;
		}
	}
	const namesWords = (names: string[] | null, count: number | null) => {
		if (!names?.length || count === null) return '';
		const first = names.slice(0, 3).join(', ');
		return count > 3 ? `${first} and ${count - 3} more` : first;
	};
</script>

<div class="poll" role="group" aria-labelledby="{uid}-h">
	<p class="head" id="{uid}-h">
		<Icon name="poll" size={16} />
		<span>Poll</span>
		<span class="dot" aria-hidden="true">·</span>
		<span class="when">{closesWords(poll.closesAt, poll.closed)}</span>
	</p>
	<ul class="opts">
		{#each poll.options as o (o.id)}
			{@const pct = share(o.count, poll.voters)}
			<li>
				<button
					type="button"
					class="opt"
					class:on={o.mine}
					aria-pressed={o.mine}
					disabled={!poll.mayVote || busy}
					onclick={() => pick(o.id)}
				>
					{#if shown}<span class="fill" style:width="{pct}%" aria-hidden="true"></span>{/if}
					<span class="mark" aria-hidden="true">
						{#if o.mine}<Icon name="check" size={14} stroke={2.6} />{/if}
					</span>
					<span class="label">
						{o.label}
						{#if o.suggested}<span class="sug">Suggested</span>{/if}
					</span>
					{#if shown && o.count !== null}
						<span class="count">
							{o.count}<span class="visually-hidden"> {o.count === 1 ? 'vote' : 'votes'}</span>
						</span>
					{/if}
				</button>
				{#if shown && o.names?.length}
					<p class="names">{namesWords(o.names, o.count)}</p>
				{/if}
			</li>
		{/each}
	</ul>
	<p class="foot">
		<span>{poll.voters} {poll.voters === 1 ? 'person has' : 'people have'} voted</span>
		{#if poll.hideResults && !poll.closed}<span>· Results show when it closes</span>{/if}
	</p>
	{#if poll.suggest && poll.mayVote}
		{#if adding}
			<form class="add" onsubmit={suggest}>
				<label class="visually-hidden" for="{uid}-s">Your option</label>
				<input
					id="{uid}-s"
					bind:value={label}
					maxlength="80"
					placeholder="Your option"
					autocomplete="off"
				/>
				<button type="submit" class="small" disabled={busy || !label.trim()}>Add</button>
				<button type="button" class="small quiet" onclick={() => (adding = false)}>Cancel</button>
			</form>
		{:else}
			<button type="button" class="small quiet" onclick={() => (adding = true)}>
				Suggest an option
			</button>
		{/if}
	{/if}
	{#if poll.mayClose}
		<button type="button" class="small quiet" disabled={busy} onclick={() => run(onclose())}>
			Close the poll now
		</button>
	{/if}
	{#if note}<p class="note" role="status">{note}</p>{/if}
</div>

<style>
	.poll {
		display: grid;
		gap: var(--s-2);
		width: min(100%, calc(var(--s-16) * 6));
		margin-block: var(--s-1);
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.when {
		font-weight: var(--w-medium);
	}
	.opts {
		display: grid;
		gap: var(--s-1h);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.opt {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--input-h);
		padding: var(--s-1) var(--s-3);
		overflow: hidden;
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition: box-shadow var(--dur-1) var(--ease-out);
	}
	.opt:disabled {
		cursor: default;
	}
	.opt.on {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
	}
	.fill {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		background: var(--accbg);
		transition: width var(--dur-2) var(--ease-out);
	}
	.mark,
	.label,
	.count {
		position: relative;
	}
	.mark {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--s-4);
		height: var(--s-4);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--ctl);
		color: var(--acc);
	}
	.on .mark {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
	}
	.label {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.sug {
		margin-inline-start: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.count {
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.names,
	.foot,
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.names {
		padding-inline-start: var(--s-3);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.add input {
		flex: 1;
		min-width: 0;
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: inset 0 0 0 1px var(--ctl); /* raw-ok: the field's hairline boundary, as every kit field */
		color: var(--ink);
		font: inherit;
	}
	.small {
		justify-self: start;
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--btn);
		color: var(--btnink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.small.quiet {
		padding: 0 var(--s-2);
		background: transparent;
		color: var(--acc);
	}
	.small.quiet:hover:not(:disabled) {
		background: var(--sf2);
	}
	.small:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.opt:focus-visible,
	.small:focus-visible,
	.add input:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	@media (prefers-reduced-motion: reduce) {
		.opt,
		.fill {
			transition: none;
		}
	}
</style>
