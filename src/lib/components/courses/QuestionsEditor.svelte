<script lang="ts">
	// A list of questions, used for the final exam's pool and for each lesson's check. Three
	// kinds: pick one (tick the right one), choose all that apply (tick the right ones), put in
	// order (write the choices in the right order; learners see them shuffled). Question ids
	// come from `newId`, which the course makes unique across the whole course.
	import { Button, Field, StatusChip } from '#lib/components/ui/index.js';
	import QuestionPreview from '#lib/components/content/previews/QuestionPreview.svelte';
	import { MAX_CHOICES, liveReview, type QuizQuestion } from '#lib/courses.js';
	import {
		TYPE_OPTIONS,
		blankQuestion,
		convertType,
		removeChoice,
		toggleMany,
		type EditQuestion
	} from './question-edit.js';

	let {
		questions = $bindable(),
		max,
		scope,
		newId,
		addLabel = 'Add a question',
		subject = 'question',
		lessons
	}: {
		questions: EditQuestion[];
		max: number;
		/** Keeps element ids apart between lists ('exam' or a lesson id). */
		scope: string;
		newId: () => string;
		addLabel?: string;
		subject?: string;
		/** Exam questions only: the lessons a question may come from (id and words). */
		lessons?: { value: string; label: string }[];
	} = $props();

	/** The preview sits beside the card once the card itself is this wide (a container query in
	 *  effect: the list item, not the window, is measured). Narrower, it is a disclosure. */
	const SIDE_AT = 1024;
	let widths = $state<Record<string, number>>({});

	const Subject = $derived(subject.charAt(0).toUpperCase() + subject.slice(1));

	function swap<T>(list: T[], i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= list.length) return;
		[list[i], list[j]] = [list[j], list[i]];
	}
</script>

<ol class="items">
	{#each questions as q, i (q.id)}
		{@const note = liveReview(q as QuizQuestion)}
		{@const side = (widths[q.id] ?? 0) >= SIDE_AT}
		<li class="wrap" bind:clientWidth={null, (v) => (widths[q.id] = v ?? 0)}>
			<div class="item" class:side>
				<span class="n" aria-hidden="true">{i + 1}</span>
				<div class="stack">
					{#if !q.checked}
						<div class="flags">
							<a class="flag" href={`/admin/courses/review#q-${q.id}`}>
								<StatusChip label="Waiting for a check" tone="neutral" icon="clock" />
							</a>
							{#if note}<StatusChip label="Needs a change" tone="neutral" icon="edit" />{/if}
						</div>
						{#if note}
							<p class="note">
								<strong>{note.by || 'A reviewer'} asked for a change:</strong>
								{note.note}
								<span class="adm-meta">
									Only people who edit courses see this note. Changing the question clears it.
								</span>
							</p>
						{/if}
					{/if}
					<Field
						type="select"
						id={`type-${scope}-${q.id}`}
						label="Kind of {subject} {i + 1}"
						value={q.type}
						onchange={(e: Event) =>
							convertType(q, (e.currentTarget as HTMLSelectElement).value as EditQuestion['type'])}
						options={TYPE_OPTIONS}
					/>
					<Field
						id={`prompt-${scope}-${q.id}`}
						label="{Subject} {i + 1}"
						bind:value={q.prompt}
						maxlength={400}
					/>
					<fieldset class="choices">
						<legend>
							{#if q.type === 'one'}
								Choices for {subject} {i + 1}: tick the right one
							{:else if q.type === 'many'}
								Choices for {subject} {i + 1}: tick every right one
							{:else}
								Choices for {subject} {i + 1}: write them in the right order
							{/if}
						</legend>
						{#if q.type === 'order'}
							<p class="adm-meta">Learners see these shuffled and put them in order.</p>
						{/if}
						{#each q.choices as _c, c (c)}
							<div class="choice">
								{#if q.type === 'one'}
									<label class="pick">
										<input
											type="radio"
											name={`right-${scope}-${q.id}`}
											checked={q.answer === c}
											onchange={() => (q.answer = c)}
										/>
										<span>{q.answer === c ? 'Right answer' : 'Right?'}</span>
									</label>
								{:else if q.type === 'many'}
									{@const on = Array.isArray(q.answer) && q.answer.includes(c)}
									<label class="pick">
										<input
											type="checkbox"
											checked={on}
											onchange={(e) =>
												toggleMany(q, c, (e.currentTarget as HTMLInputElement).checked)}
										/>
										<span>{on ? 'Right answer' : 'Right?'}</span>
									</label>
								{:else}
									<span class="step" aria-hidden="true">{c + 1}</span>
								{/if}
								<Field
									id={`choice-${scope}-${q.id}-${c}`}
									label={q.type === 'order' ? `Step ${c + 1}` : `Choice ${c + 1}`}
									bind:value={q.choices[c]}
									maxlength={200}
								/>
								<div class="mini">
									{#if q.type === 'order'}
										<Button
											type="button"
											variant="secondary"
											icon="arrow-up"
											disabled={c === 0}
											onclick={() => swap(q.choices, c, -1)}
										>
											Up<span class="visually-hidden">
												(move step {c + 1} of {subject}
												{i + 1} up)
											</span>
										</Button>
										<Button
											type="button"
											variant="secondary"
											icon="arrow-down"
											disabled={c === q.choices.length - 1}
											onclick={() => swap(q.choices, c, 1)}
										>
											Down<span class="visually-hidden">
												(move step {c + 1} of {subject}
												{i + 1} down)
											</span>
										</Button>
									{/if}
									<Button
										type="button"
										variant="quiet"
										disabled={q.choices.length <= 2}
										onclick={() => removeChoice(q, c)}
									>
										Remove<span class="visually-hidden">
											{q.type === 'order' ? ' step' : ' choice'}
											{c + 1} of {subject}
											{i + 1}
										</span>
									</Button>
								</div>
							</div>
						{/each}
						<div>
							<Button
								type="button"
								variant="secondary"
								icon="plus"
								disabled={q.choices.length >= MAX_CHOICES}
								onclick={() => q.choices.push('')}
							>
								Add {q.type === 'order' ? 'a step' : 'a choice'}<span class="visually-hidden">
									to {subject}
									{i + 1}
								</span>
							</Button>
						</div>
					</fieldset>
					<Field
						id={`why-${scope}-${q.id}`}
						label="Why that is the right answer"
						bind:value={q.why}
						maxlength={400}
						hint="One line, shown after the answers are submitted."
					/>
					{#if lessons}
						<Field
							type="select"
							id={`lesson-${scope}-${q.id}`}
							label="Lesson this comes from (optional)"
							value={q.lesson ?? ''}
							onchange={(e: Event) => {
								const v = (e.currentTarget as HTMLSelectElement).value;
								q.lesson = v || undefined;
							}}
							options={[{ value: '', label: 'No particular lesson' }, ...lessons]}
							hint="Helps a learner who misses it find the lesson to read again."
						/>
					{/if}
					<Field
						type="checkbox"
						id={`checked-${scope}-${q.id}`}
						label="Checked by a person"
						bind:checked={q.checked}
						hint="Tick it once someone has confirmed the question and its answer. Unchecked questions still count, and the course says some are being checked."
					/>
					{#if !side}
						<details class="see">
							<summary>What the learner sees</summary>
							<QuestionPreview
								question={q}
								label={`${Subject} ${i + 1}`}
								id={`qp-${scope}-${q.id}`}
							/>
						</details>
					{/if}
				</div>
				{#if side}
					<aside class="aside" aria-label={`What the learner sees, ${subject} ${i + 1}`}>
						<h4 class="aside-h">What the learner sees</h4>
						<QuestionPreview
							question={q}
							label={`${Subject} ${i + 1}`}
							id={`qp-${scope}-${q.id}`}
						/>
					</aside>
				{/if}
				<div class="tools">
					<Button
						type="button"
						variant="secondary"
						icon="arrow-up"
						onclick={() => swap(questions, i, -1)}
						disabled={i === 0}
					>
						Up<span class="visually-hidden"> (move {subject} {i + 1} up)</span>
					</Button>
					<Button
						type="button"
						variant="secondary"
						icon="arrow-down"
						onclick={() => swap(questions, i, 1)}
						disabled={i === questions.length - 1}
					>
						Down<span class="visually-hidden"> (move {subject} {i + 1} down)</span>
					</Button>
					<Button type="button" variant="quiet" onclick={() => questions.splice(i, 1)}>
						Remove<span class="visually-hidden"> {subject} {i + 1}</span>
					</Button>
				</div>
			</div>
		</li>
	{/each}
</ol>
<div class="add">
	<Button
		type="button"
		variant="secondary"
		icon="plus"
		onclick={() => questions.push(blankQuestion(newId()))}
		disabled={questions.length >= max}
	>
		{addLabel}
	</Button>
</div>

<style>
	.items {
		list-style: none;
		margin: var(--s-4) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.wrap {
		min-width: 0;
	}
	.flags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
	}
	.flag {
		text-decoration: none;
	}
	.note {
		margin: 0;
	}
	.see {
		border-top: 1px solid var(--ln);
		padding-top: var(--s-3);
	}
	.see summary {
		cursor: pointer;
		min-height: 44px;
		display: flex;
		align-items: center;
		font-weight: var(--w-semi);
	}
	.aside {
		min-width: 0;
		align-self: start;
		position: sticky;
		top: calc(var(--sticky-top) + var(--s-4));
		display: grid;
		gap: var(--s-2);
	}
	.aside-h {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.item.side {
		grid-template-columns: 40px minmax(0, 1fr) minmax(16rem, 22rem) auto;
	}
	.item {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr) auto;
		gap: var(--s-3);
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
	}
	.n {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.tools {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.choices {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.choices legend {
		font-weight: var(--w-semi);
		padding: 0;
		margin-bottom: var(--s-2);
	}
	.choice {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: var(--s-3);
		align-items: end;
	}
	.step {
		display: grid;
		place-items: center;
		min-height: 44px;
		min-width: 24px;
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.mini {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.pick {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
		cursor: pointer;
	}
	.pick input {
		width: 20px;
		height: 20px;
		accent-color: var(--acc);
	}
	.add {
		margin-top: var(--s-4);
	}
	@media (max-width: 639.98px) {
		.item {
			grid-template-columns: minmax(0, 1fr);
		}
		.n {
			display: none;
		}
		.tools {
			flex-direction: row;
			flex-wrap: wrap;
		}
		.choice {
			grid-template-columns: minmax(0, 1fr);
			align-items: start;
		}
		.step {
			display: none;
		}
	}
</style>
