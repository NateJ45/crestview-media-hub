<script lang="ts">
	// Edit one course: the basics, the lessons in order (each is a guide, with minutes and up
	// to four extra links), then the quiz. The whole course goes to the server as one JSON
	// field; the server checks it (cleanCourseMeta) and keeps a working copy that volunteers
	// see only once it is published. Lesson ids are made once and never change, so progress
	// keeps pointing at the right lesson when lessons are renamed or moved.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, Field } from '#lib/components/ui/index.js';
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import {
		COURSE_LEVELS,
		MAX_CHOICES,
		MAX_LESSONS,
		MAX_LINKS,
		MAX_QUESTIONS
	} from '#lib/courses.js';
	import { useUnsavedGuard } from '#lib/editor/index.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import EditorBar from '../content/EditorBar.svelte';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';

	type Data = import('../../../routes/(admin)/admin/courses/[slug]/$types.js').PageData;
	type Form = import('../../../routes/(admin)/admin/courses/[slug]/$types.js').ActionData;
	let { data, form }: { data: Data; form?: Form } = $props();

	type Lesson = {
		id: string;
		guide: string;
		minutes: string;
		links: { label: string; href: string }[];
		/** Added in this editor and not yet saved: its id may still follow the guide picked. */
		fresh?: boolean;
	};
	type Question = { id: string; prompt: string; choices: string[]; answer: number; why: string };

	const rand = () => Math.random().toString(36).slice(2, 7);
	const asLessons = (): Lesson[] =>
		((data.meta.lessons ?? []) as Lesson[]).map((l) => ({
			id: String(l.id ?? ''),
			guide: String(l.guide ?? ''),
			minutes: String(l.minutes ?? '5'),
			links: (l.links ?? []).map((k) => ({ label: k.label, href: k.href }))
		}));
	const asQuestions = (): Question[] =>
		((data.meta.quiz?.questions ?? []) as Question[]).map((q) => ({
			id: String(q.id ?? ''),
			prompt: String(q.prompt ?? ''),
			choices: [...(q.choices ?? [])],
			answer: Number(q.answer ?? 0),
			why: String(q.why ?? '')
		}));

	// The editor's own copy; reset whenever a save brings new data.
	let title = $state('');
	let summary = $state('');
	let job = $state('');
	let level = $state('Beginner');
	let order = $state('0');
	let passMark = $state('80');
	let lessons = $state<Lesson[]>([]);
	let questions = $state<Question[]>([]);
	let opened = $state('');
	$effect.pre(() => {
		if (opened === data.doc.updatedAt) return;
		opened = data.doc.updatedAt;
		title = data.doc.title;
		summary = String(data.meta.summary ?? '');
		job = data.meta.job ?? '';
		level = data.meta.level ?? 'Beginner';
		order = String(data.meta.order ?? 0);
		passMark = String(data.meta.quiz?.passMark ?? 80);
		lessons = asLessons();
		questions = asQuestions();
	});

	const asMeta = () => ({
		summary,
		job: job || null,
		level,
		order: Number(order),
		lessons: lessons.map((l) => ({
			id: l.id,
			guide: l.guide,
			minutes: Number(l.minutes),
			links: l.links
		})),
		quiz: {
			passMark: Number(passMark),
			questions: questions.map((q) => ({
				id: q.id,
				prompt: q.prompt,
				choices: q.choices,
				answer: q.answer,
				why: q.why
			}))
		}
	});
	const metaJson = $derived(JSON.stringify(asMeta()));
	const savedJson = $derived(
		JSON.stringify({
			t: data.doc.title,
			m: {
				summary: String(data.meta.summary ?? ''),
				job: data.meta.job ?? null,
				level: data.meta.level ?? 'Beginner',
				order: Number(data.meta.order ?? 0),
				lessons: asLessons().map((l) => ({
					id: l.id,
					guide: l.guide,
					minutes: Number(l.minutes),
					links: l.links
				})),
				quiz: {
					passMark: Number(data.meta.quiz?.passMark ?? 80),
					questions: asQuestions()
				}
			}
		})
	);
	const dirty = $derived(JSON.stringify({ t: title, m: JSON.parse(metaJson) }) !== savedJson);
	const guard = useUnsavedGuard(() => dirty);
	let busy = $state(false);

	const guideTitle = (slug: string) => data.guides.find((g) => g.slug === slug)?.title ?? slug;
	const guideId = (slug: string) => data.guides.find((g) => g.slug === slug)?.id ?? null;
	const guideOptions = $derived([
		{ value: '', label: 'Choose a guide' },
		...data.guides.map((g) => ({ value: g.slug, label: g.title })),
		// A guide that is archived or renamed away still shows, so the lesson is not lost.
		...lessons
			.filter((l) => l.guide && !data.guides.some((g) => g.slug === l.guide))
			.map((l) => ({ value: l.guide, label: `${l.guide} (not found)` }))
	]);

	function swap<T>(list: T[], i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= list.length) return;
		[list[i], list[j]] = [list[j], list[i]];
	}

	// ---- Lessons ---------------------------------------------------------------------------
	function addLesson() {
		lessons.push({ id: `lesson-${rand()}`, guide: '', minutes: '5', links: [], fresh: true });
	}
	/** An id from the guide's last address part, unless it is taken or reserved ('quiz'). */
	function idFor(slug: string, taken: Set<string>) {
		const last = slug.split('/').pop() ?? '';
		const base = /^[a-z0-9-]{1,40}$/.test(last) ? last : '';
		if (base && base !== 'quiz' && !taken.has(base)) return base;
		return `lesson-${rand()}`;
	}
	function pickGuide(l: Lesson, slug: string) {
		l.guide = slug;
		if (l.fresh && slug) {
			l.id = idFor(slug, new Set(lessons.filter((x) => x !== l).map((x) => x.id)));
		}
	}

	// ---- Quiz ------------------------------------------------------------------------------
	function addQuestion() {
		questions.push({ id: `q-${rand()}`, prompt: '', choices: ['', ''], answer: 0, why: '' });
	}
	function removeChoice(q: Question, c: number) {
		q.choices.splice(c, 1);
		if (q.answer === c) q.answer = 0;
		else if (q.answer > c) q.answer -= 1;
	}

	// No preview here and no save note: Save draft submits the form as it is.
	const dstate = $derived(
		docState({
			doc: {
				status: data.doc.archived
					? 'archived'
					: data.doc.status === 'published'
						? 'published'
						: 'draft',
				hasChanges: data.doc.hasChanges
			},
			dirty,
			hasBuiltIn: false
		})
	);
	const acts = $derived(
		barActions(dstate.key, {
			canPublish: true,
			hasPreview: false,
			publishBlocked: data.metaOk ? undefined : 'Fill in the course details first.'
		})
	);
	const sendForm = (id: string) => (document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived(
		data.doc.archived
			? []
			: [
					{
						label: 'Archive',
						danger: true,
						onselect: () =>
							dirty
								? toast.show({ message: 'Save or undo your changes first.', tone: 'info' })
								: sendForm('course-archive')
					}
				]
	);

	// Publish with unsaved words saves them first, then publishes what was saved.
	let publishAfter = $state(false);
	const publish = () => {
		if (!dirty) return sendForm('course-publish');
		publishAfter = true;
		sendForm('course-form');
	};

	const submit: SubmitFunction = ({ action }) => {
		busy = true;
		const chain = publishAfter && action.search.startsWith('?/save');
		return async ({ result, update }) => {
			const ok = result.type === 'success';
			if (ok) {
				toast.show({
					message: (result.data as { message?: string } | undefined)?.message ?? 'Done.',
					tone: 'ok'
				});
			}
			await update({ reset: false });
			busy = false;
			if (chain) {
				publishAfter = false;
				if (ok) sendForm('course-publish');
			}
		};
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<EditorBar
	state={dstate}
	actions={acts}
	saved="Last edited by {data.doc.updatedBy}, {fmtAgo(data.doc.updatedAt)}"
	onSaveDraft={() => {
		publishAfter = false;
		sendForm('course-form');
	}}
	onPublish={publish}
	archived={{ label: 'Bring it back', onclick: () => sendForm('course-unarchive') }}
	{menu}
	{busy}
/>

{#if form?.message && !form.ok}
	<p class="adm-problem" role="alert">
		{form.message}
	</p>
{/if}
{#if !data.metaOk}
	<p class="adm-muted">
		This course is not complete yet. Fill in the summary, lessons and questions, then save.
	</p>
{/if}

<div class="dash">
	<form id="course-form" class="s-12 m-12 stack" method="POST" action="?/save" use:enhance={submit}>
		<input type="hidden" name="meta" value={metaJson} />
		<input type="hidden" name="updatedAt" value={data.doc.updatedAt} />

		<Card tour="course-basics" title="The basics">
			<div class="stack">
				<Field id="course-title" label="Title" name="title" bind:value={title} maxlength={120} />
				<Field
					id="course-summary"
					label="One-line summary"
					type="textarea"
					rows={2}
					bind:value={summary}
					maxlength={300}
					hint="Shown on the Learn page under the title."
				/>
				<div class="row">
					<Field
						type="select"
						id="course-job"
						label="Job it is for"
						bind:value={job}
						options={[
							{ value: '', label: 'Any job' },
							...TRAINING_JOBS.map((j) => ({ value: j, label: TRAINING_INFO[j].job }))
						]}
					/>
					<Field
						type="select"
						id="course-level"
						label="Level"
						bind:value={level}
						options={COURSE_LEVELS.map((l) => ({ value: l, label: l }))}
					/>
					<Field
						id="course-order"
						label="Order on the Learn page"
						type="number"
						min="0"
						max="999"
						bind:value={order}
						hint="Smaller numbers come first."
					/>
				</div>
			</div>
		</Card>

		<Card tour="course-lessons" title="Lessons" figure={`${lessons.length}`}>
			<p class="adm-muted">
				Each lesson is a guide. Write or change the text in the guide itself; the course only
				decides which guides come in what order.
			</p>
			<ol class="items">
				{#each lessons as l, i (l.id)}
					<li class="item">
						<span class="n" aria-hidden="true">{i + 1}</span>
						<div class="stack">
							<Field
								type="select"
								id={`guide-${l.id}`}
								label="Lesson {i + 1}: which guide"
								value={l.guide}
								onchange={(e: Event) => pickGuide(l, (e.currentTarget as HTMLSelectElement).value)}
								options={guideOptions}
							/>
							<Field
								id={`min-${l.id}`}
								label="Minutes it takes"
								type="number"
								min="1"
								max="120"
								bind:value={l.minutes}
							/>
							{#if l.guide}
								<p class="adm-meta">
									{#if guideId(l.guide)}
										<a href={`/admin/wiki/${guideId(l.guide)}`}>
											Edit the guide: {guideTitle(l.guide)}
										</a>
									{:else}
										This guide was not found. Pick another, or make it.
									{/if}
								</p>
							{:else}
								<p class="adm-meta">
									<a href="/admin/wiki/new">New guide for this lesson</a>, then pick it here.
								</p>
							{/if}
							{#if l.links.length}
								<ul class="links">
									{#each l.links as k, n (n)}
										<li class="link">
											<Field
												id={`lbl-${l.id}-${n}`}
												label="Link {n + 1}: a few words"
												bind:value={k.label}
												maxlength={120}
											/>
											<Field
												id={`href-${l.id}-${n}`}
												label="Link {n + 1}: address"
												bind:value={k.href}
												placeholder="https://"
												inputmode="url"
											/>
											<Button type="button" variant="quiet" onclick={() => l.links.splice(n, 1)}>
												Remove link<span class="visually-hidden"> {n + 1} of lesson {i + 1}</span>
											</Button>
										</li>
									{/each}
								</ul>
							{/if}
							<div>
								<Button
									type="button"
									variant="secondary"
									icon="plus"
									disabled={l.links.length >= MAX_LINKS}
									onclick={() => l.links.push({ label: '', href: '' })}
								>
									Add a link<span class="visually-hidden"> to lesson {i + 1}</span>
								</Button>
							</div>
						</div>
						<div class="tools">
							<Button
								type="button"
								variant="secondary"
								icon="arrow-up"
								onclick={() => swap(lessons, i, -1)}
								disabled={i === 0}
							>
								Up<span class="visually-hidden"> (move lesson {i + 1} up)</span>
							</Button>
							<Button
								type="button"
								variant="secondary"
								icon="arrow-down"
								onclick={() => swap(lessons, i, 1)}
								disabled={i === lessons.length - 1}
							>
								Down<span class="visually-hidden"> (move lesson {i + 1} down)</span>
							</Button>
							<Button type="button" variant="quiet" onclick={() => lessons.splice(i, 1)}>
								Remove<span class="visually-hidden"> lesson {i + 1}</span>
							</Button>
						</div>
					</li>
				{/each}
			</ol>
			<div class="add">
				<Button
					type="button"
					variant="secondary"
					icon="plus"
					onclick={addLesson}
					disabled={lessons.length >= MAX_LESSONS}
				>
					Add a lesson
				</Button>
			</div>
		</Card>

		<Card tour="course-quiz" title="Quiz" figure={`${questions.length}`}>
			<div class="stack">
				<Field
					id="course-pass"
					label="Pass mark (percent)"
					type="number"
					min="50"
					max="100"
					bind:value={passMark}
					hint="From 50 to 100. Volunteers can take the quiz again."
				/>
			</div>
			<ol class="items">
				{#each questions as q, i (q.id)}
					<li class="item">
						<span class="n" aria-hidden="true">{i + 1}</span>
						<div class="stack">
							<Field
								id={`prompt-${q.id}`}
								label="Question {i + 1}"
								bind:value={q.prompt}
								maxlength={400}
							/>
							<fieldset class="choices">
								<legend>Choices for question {i + 1}: tick the right one</legend>
								{#each q.choices as _c, c (c)}
									<div class="choice">
										<label class="pick">
											<input
												type="radio"
												name={`right-${q.id}`}
												checked={q.answer === c}
												onchange={() => (q.answer = c)}
											/>
											<span>{q.answer === c ? 'Right answer' : 'Right?'}</span>
										</label>
										<Field
											id={`choice-${q.id}-${c}`}
											label="Choice {c + 1}"
											bind:value={q.choices[c]}
											maxlength={200}
										/>
										<Button
											type="button"
											variant="quiet"
											disabled={q.choices.length <= 2}
											onclick={() => removeChoice(q, c)}
										>
											Remove<span class="visually-hidden"> choice {c + 1} of question {i + 1}</span>
										</Button>
									</div>
								{/each}
								<Button
									type="button"
									variant="secondary"
									icon="plus"
									disabled={q.choices.length >= MAX_CHOICES}
									onclick={() => q.choices.push('')}
								>
									Add a choice<span class="visually-hidden"> to question {i + 1}</span>
								</Button>
							</fieldset>
							<Field
								id={`why-${q.id}`}
								label="Why that is the right answer"
								bind:value={q.why}
								maxlength={400}
								hint="One line, shown after the quiz is submitted."
							/>
						</div>
						<div class="tools">
							<Button
								type="button"
								variant="secondary"
								icon="arrow-up"
								onclick={() => swap(questions, i, -1)}
								disabled={i === 0}
							>
								Up<span class="visually-hidden"> (move question {i + 1} up)</span>
							</Button>
							<Button
								type="button"
								variant="secondary"
								icon="arrow-down"
								onclick={() => swap(questions, i, 1)}
								disabled={i === questions.length - 1}
							>
								Down<span class="visually-hidden"> (move question {i + 1} down)</span>
							</Button>
							<Button type="button" variant="quiet" onclick={() => questions.splice(i, 1)}>
								Remove<span class="visually-hidden"> question {i + 1}</span>
							</Button>
						</div>
					</li>
				{/each}
			</ol>
			<div class="add">
				<Button
					type="button"
					variant="secondary"
					icon="plus"
					onclick={addQuestion}
					disabled={questions.length >= MAX_QUESTIONS}
				>
					Add a question
				</Button>
			</div>
		</Card>
	</form>

	<form id="course-publish" method="POST" action="?/publish" use:enhance={submit} hidden></form>
	<form id="course-archive" method="POST" action="?/archive" use:enhance={submit} hidden></form>
	<form id="course-unarchive" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: var(--s-3);
	}
	.items {
		list-style: none;
		margin: var(--s-4) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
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
		font-weight: 700;
		color: var(--ink2);
	}
	.tools {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.links {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.link {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3);
		background: var(--sf2);
		border-radius: var(--r-md);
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
		font-weight: 600;
		padding: 0;
		margin-bottom: var(--s-2);
	}
	.choice {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: var(--s-3);
		align-items: end;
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
	@media (max-width: 640px) {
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
	}
</style>
