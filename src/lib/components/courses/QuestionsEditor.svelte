<script lang="ts">
	// A list of questions, used for the final exam's pool and for each lesson's check. Each is
	// a folded row (`FoldItem`: its words, its kind and number of choices, "Being checked" or
	// "Needs a change") that opens to its form, so a course with thirty questions is a list to
	// scan, not thirty forms to scroll. A new question opens by itself. Three
	// kinds: pick one (tick the right one), choose all that apply (tick the right ones), put in
	// order (write the choices in the right order; learners see them shuffled). Question ids
	// come from `newId`, which the course makes unique across the whole course.
	import { Button, Field, IconButton, StatusChip } from '#lib/components/ui/index.js';
	import FoldItem from './FoldItem.svelte';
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

	/** Which questions are open, by id. Shut to start with; a new one opens. */
	let open = $state<Record<string, boolean>>({});
	const allOpen = $derived(questions.length > 0 && questions.every((q) => open[q.id]));
	function setAll(on: boolean) {
		open = Object.fromEntries(questions.map((q) => [q.id, on]));
	}
	function add() {
		const q = blankQuestion(newId());
		questions.push(q);
		open[q.id] = true;
	}
	const KIND: Record<EditQuestion['type'], string> = {
		one: 'Pick one',
		many: 'Choose all that apply',
		order: 'Put in order'
	};
	/** The row's quiet line: the kind and how many choices. */
	const factsOf = (q: EditQuestion) =>
		`${KIND[q.type]} · ${q.choices.length} ${q.type === 'order' ? 'steps' : 'choices'}`;

	function swap<T>(list: T[], i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= list.length) return;
		[list[i], list[j]] = [list[j], list[i]];
	}
</script>

<ol class="items" class:none={!questions.length}>
	{#each questions as q, i (q.id)}
		{@const note = liveReview(q as QuizQuestion)}
		{@const side = (widths[q.id] ?? 0) >= SIDE_AT}
		<li
			class="wrap"
			id={`qe-${scope}-${q.id}`}
			bind:clientWidth={null, (v) => (widths[q.id] = v ?? 0)}
		>
			<FoldItem
				n={i + 1}
				title={q.prompt}
				empty="A new {subject}: open it to write it"
				meta={factsOf(q)}
				noun={subject}
				bind:open={() => !!open[q.id], (v) => (open[q.id] = v)}
				first={i === 0}
				last={i === questions.length - 1}
				onup={() => swap(questions, i, -1)}
				ondown={() => swap(questions, i, 1)}
				onremove={() => questions.splice(i, 1)}
			>
				{#snippet marks()}
					{#if note}
						<StatusChip label="Needs a change" tone="neutral" icon="edit" variant="text" />
					{:else if !q.checked}
						<StatusChip label="Being checked" tone="neutral" icon="clock" variant="text" />
					{/if}
				{/snippet}
				<div class="item" class:side>
					<div class="stack">
						{#if note}
							<p class="note">
								<strong>{note.by || 'A reviewer'} asked for a change:</strong>
								{note.note}
								<span class="adm-meta">
									Only people who edit courses see this note. Changing the question clears it.
								</span>
							</p>
						{/if}
						<div class="top">
							<Field
								id={`prompt-${scope}-${q.id}`}
								label="{Subject} {i + 1}"
								bind:value={q.prompt}
								maxlength={400}
							/>
							<Field
								type="select"
								id={`type-${scope}-${q.id}`}
								label="Kind"
								value={q.type}
								onchange={(e: Event) =>
									convertType(
										q,
										(e.currentTarget as HTMLSelectElement).value as EditQuestion['type']
									)}
								options={TYPE_OPTIONS}
							/>
						</div>
						<fieldset class="choices">
							<legend>
								{#if q.type === 'one'}
									Choices: tick the right one
								{:else if q.type === 'many'}
									Choices: tick every right one
								{:else}
									Steps, in the right order
								{/if}
								<span class="visually-hidden">for {subject} {i + 1}</span>
							</legend>
							{#if q.type === 'order'}
								<p class="adm-meta">Learners see these shuffled and put them in order.</p>
							{/if}
							<div class="grid">
								{#each q.choices as _c, c (c)}
									<div class="choice">
										{#if q.type === 'one'}
											<label class="pick" class:on={q.answer === c}>
												<input
													type="radio"
													name={`right-${scope}-${q.id}`}
													checked={q.answer === c}
													onchange={() => (q.answer = c)}
												/>
												<span>{q.answer === c ? 'Right' : 'Right?'}</span>
											</label>
										{:else if q.type === 'many'}
											{@const on = Array.isArray(q.answer) && q.answer.includes(c)}
											<label class="pick" class:on>
												<input
													type="checkbox"
													checked={on}
													onchange={(e) =>
														toggleMany(q, c, (e.currentTarget as HTMLInputElement).checked)}
												/>
												<span>{on ? 'Right' : 'Right?'}</span>
											</label>
										{:else}
											<span class="step" aria-hidden="true">{c + 1}</span>
										{/if}
										<Field
											id={`choice-${scope}-${q.id}-${c}`}
											label={q.type === 'order' ? `Step ${c + 1}` : `Choice ${c + 1}`}
											hideLabel
										>
											{#snippet children(a)}
												<input
													class="input"
													type="text"
													maxlength="200"
													placeholder={q.type === 'order' ? `Step ${c + 1}` : `Choice ${c + 1}`}
													bind:value={q.choices[c]}
													{...a}
												/>
											{/snippet}
										</Field>
										<div class="mini">
											{#if q.type === 'order'}
												<IconButton
													icon="arrow-up"
													label="Move step {c + 1} of {subject} {i + 1} up"
													disabled={c === 0}
													onclick={() => swap(q.choices, c, -1)}
												/>
												<IconButton
													icon="arrow-down"
													label="Move step {c + 1} of {subject} {i + 1} down"
													disabled={c === q.choices.length - 1}
													onclick={() => swap(q.choices, c, 1)}
												/>
											{/if}
											<IconButton
												icon="close"
												label="Remove {q.type === 'order' ? 'step' : 'choice'} {c +
													1} of {subject} {i + 1}"
												disabled={q.choices.length <= 2}
												onclick={() => removeChoice(q, c)}
											/>
										</div>
									</div>
								{/each}
							</div>
							<div>
								<Button
									type="button"
									variant="quiet"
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
								label="Lesson this comes from"
								optional
								value={q.lesson ?? ''}
								onchange={(e: Event) => {
									const v = (e.currentTarget as HTMLSelectElement).value;
									q.lesson = v || undefined;
								}}
								options={[{ value: '', label: 'No particular lesson' }, ...lessons]}
								hint="Helps a learner who misses it find the lesson to read again."
							/>
						{/if}
						<div class="mark">
							<Field
								type="checkbox"
								id={`checked-${scope}-${q.id}`}
								label="Checked by a person"
								bind:checked={q.checked}
								hint="Tick it once someone has confirmed the question and its answer. Until then it still counts, and the course says some questions are being checked."
							/>
							{#if !q.checked}
								<a class="adm-meta" href={`/admin/wiki?kind=questions#q-${q.id}`}>
									See it in the review list
								</a>
							{/if}
						</div>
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
				</div>
			</FoldItem>
		</li>
	{/each}
</ol>
<div class="add">
	<Button
		type="button"
		variant="secondary"
		icon="plus"
		onclick={add}
		disabled={questions.length >= max}
	>
		{addLabel}
	</Button>
	{#if questions.length > 1}
		<Button type="button" variant="quiet" onclick={() => setAll(!allOpen)}>
			{allOpen ? 'Fold them all' : 'Open them all'}
		</Button>
	{/if}
</div>

<style>
	.items {
		list-style: none;
		margin: var(--s-4) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.items.none {
		display: none;
	}
	.wrap {
		min-width: 0;
	}
	.note {
		margin: 0;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.item {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-5);
		padding-top: var(--s-2);
	}
	.item.side {
		grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem);
	}
	/* The question and its kind share a row: the words get the width, the kind stays short. */
	.top {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 14rem);
		gap: var(--s-3);
		align-items: start;
	}
	.see {
		border-top: var(--ring-w-1) solid var(--ln);
		padding-top: var(--s-3);
	}
	.see summary {
		cursor: pointer;
		min-height: var(--tap);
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
	.choices {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.choices legend {
		font-weight: var(--w-semi);
		padding: 0;
		margin-bottom: var(--s-2);
	}
	/* One grid for every choice, so the marks, the boxes and the buttons each keep a column
	   and every box starts and ends on the same line. */
	.grid {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr) max-content;
		gap: var(--s-2) var(--s-3);
		align-items: center;
	}
	.choice {
		display: grid;
		grid-template-columns: subgrid;
		grid-column: 1 / -1;
		align-items: center;
	}
	.step {
		display: grid;
		place-items: center;
		min-width: var(--s-6);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.mini {
		display: flex;
		align-items: center;
	}
	.pick {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		color: var(--ink2);
		cursor: pointer;
	}
	.pick.on {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.pick input {
		inline-size: var(--s-5);
		block-size: var(--s-5);
		accent-color: var(--acc);
	}
	.mark {
		display: grid;
		gap: var(--s-1);
		padding-top: var(--s-3);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	@media (max-width: 639.98px) {
		.top {
			grid-template-columns: minmax(0, 1fr);
		}
		.grid {
			gap: var(--s-2);
		}
	}
</style>
