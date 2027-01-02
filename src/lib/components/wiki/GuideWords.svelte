<script lang="ts">
	// "Edit" on the guide itself (DESIGN.md "Edit on the guide"): the title, the summary and the
	// words become the writing area where they stand, in the same type and at the same place on the
	// page, with one docked bar (Cancel, Publish). The page brings this in only when a leader
	// presses Edit, so a reader never carries the editor. Who it is for, its symptoms, drafts and
	// the history stay in the full editor (/admin/wiki/<id>).
	import { onMount, tick } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import BlockEditor from '#lib/editor/BlockEditor.svelte';
	import { ActionBar, ConfirmSheet } from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
	import { WIKI_LIMITS } from '#lib/wiki/types.js';
	import { uploadWikiPicture } from '#lib/wiki/upload.js';
	import { publishWords, type OpenWords } from '#lib/wiki/words.js';
	import { keepPlace, type Place } from '#lib/wiki/place.js';

	let {
		id,
		what = 'guide',
		note = 'The team sees this when you publish',
		words,
		place = null,
		ondone
	}: {
		id: string;
		/** What people call it: a lesson's words are a guide page underneath. */
		what?: 'guide' | 'lesson';
		/** One line beside Publish. */
		note?: string;
		words: OpenWords;
		/** Where the reader was, so the same part stays in front of them. */
		place?: Place | null;
		/** Back to reading; `published` when the words went live. */
		ondone: (published: boolean) => Promise<void> | void;
	} = $props();

	// svelte-ignore state_referenced_locally
	const before = { title: words.title, summary: words.summary, body: words.body };
	let title = $state(before.title);
	let summary = $state(before.summary);
	let body = $state(before.body);
	let mode = $state<'rich' | 'markdown'>('rich');
	let busy = $state(false);
	let problem = $state('');
	let root = $state<HTMLElement>();
	let asking = $state(false);
	/** Where a link pressed in the middle of a change was going. */
	let bound: URL | null = null;
	let leaving = false;

	const dirty = $derived(
		title !== before.title || summary !== before.summary || body !== before.body
	);

	onMount(() => {
		root?.focus({ preventScroll: true });
		return keepPlace(() => root, place);
	});

	beforeNavigate((nav) => {
		if (!dirty || leaving) return;
		nav.cancel();
		// Closing the window shows the browser's own question; a link asks ours.
		if (nav.willUnload || !nav.to) return;
		bound = nav.to.url;
		asking = true;
	});

	function cancel() {
		bound = null;
		if (dirty) asking = true;
		else void ondone(false);
	}
	async function throwAway() {
		asking = false;
		leaving = true;
		if (bound) await goto(bound);
		else await ondone(false);
	}

	async function publish() {
		if (busy) return;
		busy = true;
		problem = '';
		const r = await publishWords(id, { title, summary, body, base: words.base });
		if (!r.ok) {
			busy = false;
			problem = r.message;
			await tick();
			root?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' });
			return;
		}
		leaving = true;
		await ondone(true);
		toast.show({
			message: 'Published. The team sees it now.',
			tone: 'ok',
			undo: r.unchanged
				? undefined
				: async () => {
						const back = await publishWords(id, { ...before, base: r.base });
						if (!back.ok) throw new Error(back.message);
						await ondone(true);
					}
		});
	}

	// One line of title, however it is typed or pasted.
	const oneLine = (e: KeyboardEvent) => {
		if (e.key === 'Enter') e.preventDefault();
	};
</script>

<section class="gw" bind:this={root} tabindex="-1" aria-label="Editing this {what}">
	<BlockEditor
		bind:value={body}
		bind:mode
		links={words.links}
		upload={uploadWikiPicture}
		maxImageBytes={WIKI_LIMITS.assetBytes}
		label="The {what}'s words"
	>
		{#snippet lead()}
			<div class="lead">
				{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
				<textarea
					class="title"
					rows="1"
					aria-label="Title"
					maxlength={WIKI_LIMITS.title}
					value={title}
					oninput={(e) => (title = e.currentTarget.value.replace(/\s*\n\s*/g, ' '))}
					onkeydown={oneLine}></textarea>
				<textarea
					class="sum"
					rows="1"
					aria-label="Summary, one line under the title"
					placeholder="One line on what this {what} is for"
					maxlength={WIKI_LIMITS.summary}
					value={summary}
					oninput={(e) => (summary = e.currentTarget.value.replace(/\s*\n\s*/g, ' '))}
					onkeydown={oneLine}></textarea>
			</div>
		{/snippet}
	</BlockEditor>
	<ActionBar
		label="Editing this {what}"
		primary={{
			label: 'Publish',
			icon: 'check',
			onclick: publish,
			busy,
			busyLabel: 'Publishing',
			disabled: !dirty,
			disabledReason: 'Tap any words to change them'
		}}
		secondary={{ label: 'Cancel', onclick: cancel }}
		{note}
	/>
</section>

<ConfirmSheet
	bind:open={asking}
	title="Throw away your changes?"
	body="The {what} stays as the team sees it now."
	confirmLabel="Throw them away"
	cancelLabel="Keep writing"
	onconfirm={throwAway}
/>

<style>
	.gw {
		/* The toolbar sticks under the top rail (from 1024px) and the guide's phone bar, if any. */
		--fx-top: calc(var(--rail-top, 0px) + var(--read-top, 0px));
		min-width: 0;
		outline: none;
	}
	.lead {
		display: grid;
		gap: var(--s-2);
		padding-bottom: var(--s-3);
	}
	textarea {
		display: block;
		width: 100%;
		margin: 0;
		padding: var(--s-1) var(--s-2);
		border: 0;
		border-radius: var(--r-xs);
		background: transparent;
		box-shadow: var(--ring);
		color: var(--ink);
		font: inherit;
		resize: none;
		overflow: hidden;
		field-sizing: content;
		transition: box-shadow var(--dur-1) var(--press);
	}
	textarea:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 1px;
	}
	/* The guide's own title and summary type (wiki/[...slug]), so nothing jumps. */
	.title {
		font-weight: var(--w-bold);
		font-size: var(--t-2xl);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
	}
	.sum {
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.problem {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--badbg);
		color: var(--bad);
		font-weight: var(--w-semi);
	}
</style>
