<script lang="ts">
	// Course questions waiting for a person to check them. Each course is a card; inside it the
	// questions are grouped by lesson check and final exam, with the right answer laid out so
	// it can be read at a glance. "Mark checked" works one question at a time or a whole course.
	import { enhance } from '$app/forms';
	import { Button, Card, EmptyState } from '#lib/components/ui/index.js';
	type Data = import('../../../routes/(admin)/admin/courses/review/$types.js').PageData;
	type Form = import('../../../routes/(admin)/admin/courses/review/$types.js').ActionData;
	let { data, form }: { data: Data; form?: Form } = $props();
	let busy = $state('');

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
		{word(data.total)} waiting in {data.courses.length}
		{data.courses.length === 1 ? 'course' : 'courses'}. Unchecked questions still count for
		volunteers; the course just says some are being checked.
	</p>
	<div class="stack">
		{#each data.courses as c (c.slug)}
			<Card title={c.title} figure={`${c.unchecked}`}>
				<div class="head">
					{#if c.canEdit}
						<a href={`/admin/courses/${c.slug}`}>Open the course editor</a>
					{/if}
					<form
						method="POST"
						action="?/check"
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
							<li class="q">
								<div class="body">
									<p class="kind">{kind(q.type)}</p>
									<p class="prompt">{q.prompt}</p>
									<ul class="lines">
										{#each q.lines as l, n (n)}
											<li class:right={l.right && q.type !== 'order'}>
												{#if q.type === 'order'}
													<span class="mark">{n + 1}.</span>
												{:else}
													<span class="mark">{l.right ? 'Right answer:' : 'Not right:'}</span>
												{/if}
												<span>{l.text}</span>
											</li>
										{/each}
									</ul>
									{#if q.why}<p class="why">Why: {q.why}</p>{/if}
								</div>
								<form
									method="POST"
									action="?/check"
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
									<Button type="submit" icon="check" disabled={busy !== ''}>
										Mark checked<span class="visually-hidden">
											({g.label}, question {i + 1}: {q.prompt})
										</span>
									</Button>
								</form>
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
		font-weight: var(--w-bold);
	}
	.qs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.q {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--s-4);
		align-items: start;
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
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
		margin-top: var(--s-1) !important;
	}
	.lines {
		list-style: none;
		margin: var(--s-3) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-1);
	}
	.lines li {
		display: flex;
		gap: var(--s-2);
	}
	.lines li.right {
		font-weight: var(--w-semi);
	}
	.mark {
		flex: none;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.why {
		margin-top: var(--s-3) !important;
		color: var(--ink2);
	}
	@media (max-width: 639.98px) {
		.q {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
