<script lang="ts">
	// The AI helpers' replies, drawn above the message bar (docs/REFERENCE.md "Team chat", "AI helpers",
	// DESIGN.md "Chat AI"). Every row is private to this person, lives only in this page (never stored,
	// never posted as a message) and says "From Hub (AI), check it". The room calls the methods below
	// when a person presses something: sends "@Hub ...", opens "Catch me up" from the room menu, picks
	// "Find a panic card" or "Make a guide draft" on a message. Nothing here runs by itself.
	import { rise } from '#lib/motion.js';
	import IconButton from '../ui/IconButton.svelte';
	import Button from '../ui/Button.svelte';

	let { room }: { room: string } = $props();

	const LABEL = 'From Hub (AI), check it';

	type Reply = {
		ok: boolean;
		message?: string;
		[k: string]: unknown;
	};
	type Row =
		| {
				id: number;
				kind: 'ask';
				q: string;
				wait: boolean;
				sentences: { text: string; sources: number[] }[];
				sources: { n: number; title: string; href: string }[];
				note: string;
		  }
		| { id: number; kind: 'catchup'; wait: boolean; lines: string[]; count: number; note: string }
		| {
				id: number;
				kind: 'panic';
				wait: boolean;
				hit: PanicHit | null;
				picked: boolean;
				note: string;
		  }
		| {
				id: number;
				kind: 'guide';
				wait: boolean;
				title: string;
				summary: string;
				body: string;
				note: string;
				saved: string;
		  }
		| { id: number; kind: 'brief'; wait: boolean; text: string; note: string; copied: boolean };
	type PanicHit = {
		title: string;
		href: string;
		grab: string;
		fallback: string;
		tries: { text: string; guide: { slug: string; title: string } | null }[];
	};

	let rows = $state<Row[]>([]);
	let next = 0;
	let status = $state('');

	async function post(body: Record<string, unknown>): Promise<Reply> {
		try {
			const res = await fetch('/my/chat/ai', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (!res.ok) return { ok: false, message: 'The AI helpers are not available here.' };
			return (await res.json()) as Reply;
		} catch {
			return { ok: false, message: 'The AI helper could not be reached. Try again.' };
		}
	}

	function add(r: Row) {
		rows = [...rows, r];
		return r.id;
	}
	const patch = (id: number, p: Partial<Row>) =>
		(rows = rows.map((r) => (r.id === id ? ({ ...r, ...p } as Row) : r)));
	export function dismiss(id: number) {
		rows = rows.filter((r) => r.id !== id);
	}

	/** "@Hub question": the words after @Hub. */
	export async function ask(question: string) {
		const id = add({
			id: ++next,
			kind: 'ask',
			q: question,
			wait: true,
			sentences: [],
			sources: [],
			note: ''
		});
		status = 'Asking the hub.';
		const r = await post({ op: 'ask', room, question });
		const a = r.ok ? (r.answer as { sentences: never[]; sources: never[] } | null) : null;
		patch(id, {
			wait: false,
			sentences: a?.sentences ?? [],
			sources: a?.sources ?? [],
			note: a ? '' : String(r.message ?? 'I could not find that in the hub.')
		} as Partial<Row>);
		status = a ? 'The hub answered.' : 'No answer.';
	}

	export async function catchUp() {
		const id = add({ id: ++next, kind: 'catchup', wait: true, lines: [], count: 0, note: '' });
		status = 'Reading what you missed.';
		const r = await post({ op: 'catchup', room });
		patch(id, {
			wait: false,
			lines: r.ok ? (r.lines as string[]) : [],
			count: r.ok ? Number(r.count) : 0,
			note: r.ok ? '' : String(r.message ?? '')
		} as Partial<Row>);
		status = r.ok ? 'Caught up.' : 'Nothing to catch up on.';
	}

	export async function findPanic(message: number) {
		const id = add({ id: ++next, kind: 'panic', wait: true, hit: null, picked: false, note: '' });
		status = 'Looking for a panic card.';
		const r = await post({ op: 'panic', room, message });
		const h = r.ok ? (r.hit as { card: PanicHit; picked: boolean } | null) : null;
		patch(id, {
			wait: false,
			hit: h?.card ?? null,
			picked: !!h?.picked,
			note: h ? '' : String(r.message ?? 'No panic card matches that message.')
		} as Partial<Row>);
		status = h ? 'Found a panic card.' : 'No panic card found.';
	}

	export async function makeGuide(root: number | null) {
		const id = add({
			id: ++next,
			kind: 'guide',
			wait: true,
			title: '',
			summary: '',
			body: '',
			note: '',
			saved: ''
		});
		status = 'Drafting a guide.';
		const r = await post({ op: 'guide', room, root });
		patch(id, {
			wait: false,
			title: r.ok ? String(r.title) : '',
			summary: r.ok ? String(r.summary) : '',
			body: r.ok ? String(r.body) : '',
			note: r.ok ? '' : String(r.message ?? '')
		} as Partial<Row>);
		status = r.ok ? 'Draft ready to edit.' : 'No draft.';
	}

	export async function makeBrief() {
		const id = add({ id: ++next, kind: 'brief', wait: true, text: '', note: '', copied: false });
		status = 'Drafting a brief.';
		const r = await post({ op: 'brief', room });
		patch(id, {
			wait: false,
			text: r.ok ? String(r.text) : '',
			note: r.ok ? '' : String(r.message ?? '')
		} as Partial<Row>);
		status = r.ok ? 'Draft ready to edit.' : 'No draft.';
	}

	async function saveGuide(r: Extract<Row, { kind: 'guide' }>) {
		const out = await post({ op: 'guide-save', title: r.title, summary: r.summary, body: r.body });
		patch(r.id, out.ok ? { saved: String(out.href) } : { note: String(out.message ?? '') });
	}

	async function copy(r: Extract<Row, { kind: 'brief' }>) {
		try {
			await navigator.clipboard.writeText(r.text);
			patch(r.id, { copied: true });
		} catch {
			patch(r.id, { note: 'That could not be copied. Select the words and copy them.' });
		}
	}

	export const open = () => rows.length > 0;
</script>

<div class="live" role="status" aria-live="polite">{status}</div>
{#if rows.length}
	<section class="ai" aria-label="Hub AI replies, only you can see these">
		{#each rows as r (r.id)}
			<article class="row" in:rise>
				<header class="head">
					<span class="who">Hub</span>
					<span class="meta">
						<span class="tag">{LABEL}</span><span class="only">Only you see this</span>
					</span>
					<span class="x">
						<IconButton icon="close" label="Dismiss" onclick={() => dismiss(r.id)} />
					</span>
				</header>

				{#if r.wait}
					<p class="wait">Working on it. This takes a few seconds.</p>
				{:else if r.kind === 'ask'}
					<p class="q">You asked: {r.q}</p>
					{#if r.sentences.length}
						<p class="body">
							{#each r.sentences as s, i (i)}{s.text}
								{#each s.sources as n (n)}<sup class="cite">{n}</sup>{/each}{' '}{/each}
						</p>
						<ol class="src" aria-label="Sources">
							{#each r.sources as s (s.n)}
								<li value={s.n}><a href={s.href}>{s.title}</a></li>
							{/each}
						</ol>
					{:else}
						<p class="body">{r.note}</p>
					{/if}
				{:else if r.kind === 'catchup'}
					{#if r.lines.length}
						<p class="q">What you missed ({r.count} {r.count === 1 ? 'message' : 'messages'})</p>
						<ul class="lines">
							{#each r.lines as l, i (i)}<li>{l}</li>{/each}
						</ul>
					{:else}
						<p class="body">{r.note}</p>
					{/if}
				{:else if r.kind === 'panic'}
					{#if r.hit}
						<p class="q">
							Panic card: <a href={r.hit.href}>{r.hit.title}</a>
							{#if r.picked}<span class="muted"> (the helper chose between close cards)</span>{/if}
						</p>
						<ol class="steps">
							{#each r.hit.tries as t, i (i)}
								<li>
									{t.text}
									{#if t.guide}<a href="/wiki/{t.guide.slug}">{t.guide.title}</a>{/if}
								</li>
							{/each}
						</ol>
						{#if r.hit.grab}<p class="body">Still stuck? Grab {r.hit.grab}.</p>{/if}
						{#if r.hit.fallback}<p class="body">Fallback: {r.hit.fallback}</p>{/if}
					{:else}
						<p class="body">{r.note}</p>
					{/if}
				{:else if r.kind === 'guide'}
					{#if r.body}
						<p class="q">A guide draft from this thread. Edit it, then save it as a draft guide.</p>
						<label class="f">Title<input type="text" bind:value={r.title} maxlength="120" /></label>
						<label class="f">
							Summary<input type="text" bind:value={r.summary} maxlength="300" />
						</label>
						<label class="f">
							Guide (Markdown)<textarea rows="10" bind:value={r.body}></textarea>
						</label>
						{#if r.note}<p class="body" role="alert">{r.note}</p>{/if}
						{#if r.saved}
							<p class="body">
								Saved as a draft. <a href={r.saved}>Open it in the guide editor</a> to check it and publish.
							</p>
						{:else}
							<div class="acts">
								<Button variant="primary" size="sm" onclick={() => void saveGuide(r)}>
									Save as a draft guide
								</Button>
							</div>
						{/if}
					{:else}
						<p class="body">{r.note}</p>
					{/if}
				{:else if r.kind === 'brief'}
					{#if r.text}
						<p class="q">A draft brief. Edit it, then copy it where you need it.</p>
						<label class="f">Draft<textarea rows="10" bind:value={r.text}></textarea></label>
						{#if r.note}<p class="body" role="alert">{r.note}</p>{/if}
						<div class="acts">
							<Button variant="secondary" size="sm" onclick={() => void copy(r)}>
								{r.copied ? 'Copied' : 'Copy the draft'}
							</Button>
						</div>
					{:else}
						<p class="body">{r.note}</p>
					{/if}
				{/if}
			</article>
		{/each}
	</section>
{/if}

<style>
	.live {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.ai {
		display: grid;
		gap: var(--s-2);
		max-height: 45vh; /* raw-ok: keeps the message list in view above the bar */
		overflow-y: auto;
		padding: var(--s-2) var(--s-4) 0;
	}
	.row {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.head {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.who {
		font-weight: var(--w-bold);
	}
	.tag {
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.only {
		color: var(--ink3);
		font-size: var(--t-xs);
	}
	.q {
		margin: 0;
		font-weight: var(--w-semi);
	}
	.body,
	.wait {
		margin: 0;
		color: var(--ink2);
		line-height: var(--lh-read, 1.5);
	}
	.cite {
		margin-inline-start: 2px; /* raw-ok: keeps a source number off its word */
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.src,
	.lines,
	.steps {
		margin: 0;
		padding-inline-start: var(--s-5);
		display: grid;
		gap: var(--s-1);
	}
	.muted {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	a {
		color: var(--acc);
	}
	.f {
		display: grid;
		gap: var(--s-1);
		font-weight: var(--w-semi);
	}
	.f input,
	.f textarea {
		min-height: var(--s-10);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln); /* raw-ok: a field's hairline */
		border-radius: var(--r-sm);
		background: var(--bg);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-regular);
	}
	.f textarea {
		resize: vertical;
	}
	.f input:focus-visible,
	.f textarea:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the field */
	}
	.acts {
		display: flex;
		gap: var(--s-2);
	}
</style>
