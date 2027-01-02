<script lang="ts">
	// Course questions waiting for a person to check them. Each course is a card; inside it the
	// questions are grouped by lesson check and final exam. A question's answers sit in one
	// grid (a mark column, then the words), so right and not right line up and the right answer
	// reads at a glance. "Mark checked" works one question at a time or a whole course; the two
	// buttons beside a question are the same width.
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import { expand } from '#lib/motion.js';
	import { Button, Card, EmptyState, Field, StatusChip } from '#lib/components/ui/index.js';
	import type { QuestionsData } from '#lib/server/academy-editing-read.js';
	let {
		data,
		form,
		checkAction = '?/check',
		changeAction = '?/change'
	}: {
		data: QuestionsData;
		form?: { ok?: boolean; message?: string } | null;
		/** The page's own actions (Academy editing names them apart from the old page's). */
		checkAction?: string;
		changeAction?: string;
	} = $props();
	let busy = $state('');
	/** The question whose "Needs a change" note box is open, and what is typed in it. */
	let noting = $state('');
	let noteText = $state('');
	const openNote = (id: string, current: string) => {
		noting = id;
		noteText = current;
	};

	const kind = (t: string) =>
		t === 'many' ? 'Choose all that apply' : t === 'order' ? 'Put in order' : 'Pick one';
	const word = (n: number) => `${n} ${n === 1 ? 'question' : 'questions'}`;
</script>

{#if form?.message}
	<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
		{form.message}
	</p>
{/if}

{#if data.courses.length === 0}
	<EmptyState title="Nothing is waiting for a check" icon="book">
		Every question in your courses has been checked by a person.
	</EmptyState>
{:else}
	<p class="adm-muted">
		A question still counts for learners while it waits; the course just says some questions are
		being checked.
	</p>
	<div class="stack">
		{#each data.courses as c (c.slug)}
			<Card title={c.title} figure={`${c.unchecked}`}>
				<div class="head">
					{#if c.canEdit}
						<Button variant="quiet" icon="edit" href={`/admin/courses/${c.slug}`}>
							Open the course editor<span class="visually-hidden"> for {c.title}</span>
						</Button>
					{:else}
						<span></span>
					{/if}
					<form
						method="POST"
						action={checkAction}
						use:enhance={() => {
							busy = `all-${c.slug}`;
							return async ({ update }) => {
								await update();
								busy = '';
							};
						}}
					>
						<input type="hidden" name="slug" value={c.slug} />
						<input type="hidden" name="all" value="1" />
						<Button type="submit" variant="secondary" icon="check" disabled={busy !== ''}>
							Mark all in this course checked<span class="visually-hidden">
								({word(c.unchecked)} in {c.title})
							</span>
						</Button>
					</form>
				</div>
				{#each c.groups as g (g.where)}
					<h3 class="group">{g.label}</h3>
					<ol class="qs">
						{#each g.questions as q, i (q.id)}
							<li class="q" id={`q-${q.id}`}>
								<div class="body">
									<p class="kind">{kind(q.type)}</p>
									{#if q.sent}
										<p class="sent">
											<StatusChip label="Needs a change" tone="neutral" icon="edit" />
											Sent to the author{q.sent.by ? ` by ${q.sent.by}` : ''}: {q.sent.note}
										</p>
									{/if}
									<p class="prompt">{q.prompt}</p>
									<ul class="lines">
										{#each q.lines as l, n (n)}
											<li class:right={l.right && q.type !== 'order'}>
												{#if q.type === 'order'}
													<span class="mark">{n + 1}</span>
												{:else if l.right}
													<span class="mark yes"><Icon name="check" size={16} /> Right</span>
												{:else}
													<span class="mark">Not right</span>
												{/if}
												<span>{l.text}</span>
											</li>
										{/each}
									</ul>
									{#if q.why}<p class="why">Why: {q.why}</p>{/if}
								</div>
								<div class="acts">
									<form
										method="POST"
										action={checkAction}
										use:enhance={() => {
											busy = q.id;
											return async ({ update }) => {
												await update();
												busy = '';
											};
										}}
									>
										<input type="hidden" name="slug" value={c.slug} />
										<input type="hidden" name="id" value={q.id} />
										<Button type="submit" icon="check" full disabled={busy !== ''}>
											Mark checked<span class="visually-hidden">
												({g.label}, question {i + 1}: {q.prompt})
											</span>
										</Button>
									</form>
									<Button
										type="button"
										variant="secondary"
										icon="edit"
										full
										aria-expanded={noting === q.id}
										onclick={() =>
											noting === q.id ? (noting = '') : openNote(q.id, q.sent?.note ?? '')}
									>
										Needs a change<span class="visually-hidden">
											({g.label}, question {i + 1}: {q.prompt})
										</span>
									</Button>
								</div>
								{#if noting === q.id}
									<form
										transition:expand
										class="note-form"
										method="POST"
										action={changeAction}
										use:enhance={() => {
											busy = q.id;
											return async ({ update, result }) => {
												await update();
												busy = '';
												if (result.type === 'success') noting = '';
											};
										}}
									>
										<input type="hidden" name="slug" value={c.slug} />
										<input type="hidden" name="id" value={q.id} />
										<Field
											type="textarea"
											rows={3}
											id={`note-${q.id}`}
											name="note"
											label="What should change?"
											bind:value={noteText}
											maxlength={300}
											hint="Only the people who edit courses see this, in the course editor. The question stays waiting for a check."
										/>
										<div class="note-acts">
											<Button type="button" variant="secondary" onclick={() => (noting = '')}>
												Cancel
											</Button>
											<Button type="submit" disabled={busy !== '' || !noteText.trim()}>
												Send to the author
											</Button>
										</div>
									</form>
								{/if}
							</li>
						{/each}
					</ol>
				{/each}
			</Card>
		{/each}
	</div>
{/if}

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		align-items: center;
		justify-content: space-between;
	}
	.group {
		margin: var(--s-5) 0 var(--s-2);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.qs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.q {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 12rem);
		gap: var(--s-4);
		align-items: start;
		padding: var(--s-4);
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		scroll-margin-top: calc(var(--sticky-top) + var(--s-4));
	}
	.q:target {
		border-color: var(--acc);
	}
	.acts {
		display: grid;
		gap: var(--s-2);
	}
	.sent {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
		color: var(--ink2);
	}
	.note-form {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--s-3);
	}
	.note-acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		justify-content: flex-end;
	}
	.body {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.body > p {
		margin: 0;
	}
	.kind {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.prompt {
		font-weight: var(--w-semi);
	}
	/* One grid for the answers: the marks keep a column, so every answer starts on one line. */
	.lines {
		list-style: none;
		margin: var(--s-2) 0;
		padding: 0;
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--s-1) var(--s-3);
	}
	.lines li {
		display: grid;
		grid-template-columns: subgrid;
		grid-column: 1 / -1;
		align-items: baseline;
		color: var(--ink2);
	}
	.lines li.right {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	.mark.yes {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.why {
		color: var(--ink2);
	}
	@media (max-width: 639.98px) {
		.q {
			grid-template-columns: minmax(0, 1fr);
		}
		.acts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
