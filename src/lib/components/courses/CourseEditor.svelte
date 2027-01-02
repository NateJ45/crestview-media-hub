<script lang="ts">
	// Edit one course (docs/DESIGN.md "Course editor"): its lessons in order, then the final exam, with
	// what the course is called beside them. "Add a lesson" names one and opens its page to write, and
	// every row has "Edit the words", so nobody has to leave for the guides and come back. The course
	// goes to the server as one JSON field; the server checks it (cleanCourseMeta) and keeps a working
	// copy that volunteers see only once it is published. Lesson ids are made once and never change, so
	// progress keeps pointing at the right lesson when lessons are renamed or moved.
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import HiddenFields from '#lib/components/admin/HiddenFields.svelte';
	import { Button, Card, EmptyState, Field, StatusChip } from '#lib/components/ui/index.js';
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import { withFrom } from '#lib/back-link.js';
	import {
		courseNeeds,
		isShelf,
		lessonIdFrom,
		pageOf,
		type LessonGuide
	} from '#lib/course-lessons.js';
	import { COURSE_LEVELS, DEFAULT_PASS_MARK, MAX_LESSONS, MAX_QUESTIONS } from '#lib/courses.js';
	import { useUnsavedGuard } from '#lib/editor/index.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { expand } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import EditorBar from '../content/EditorBar.svelte';
	import FoldItem from './FoldItem.svelte';
	import LessonAdd from './LessonAdd.svelte';
	import LessonFields from './LessonFields.svelte';
	import QuestionsEditor from './QuestionsEditor.svelte';
	import { fromEditLesson, lessonFacts, toEditLessons, type EditLesson } from './lesson-edit.js';
	import { fromEditQuestion, toEditQuestions, type EditQuestion } from './question-edit.js';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';

	type Data = import('../../../routes/(admin)/admin/courses/[slug]/$types.js').PageData;
	type Form = import('../../../routes/(admin)/admin/courses/[slug]/$types.js').ActionData;
	let { data, form }: { data: Data; form?: Form } = $props();

	const asLessons = () => toEditLessons(data.meta.lessons);
	const asQuestions = (): EditQuestion[] => toEditQuestions(data.meta.quiz?.questions);
	/** Blank (all of them) or the stored number. */
	const asDraw = () => {
		const d = (data.meta.quiz as { draw?: number } | undefined)?.draw;
		return d ? String(d) : '';
	};

	// The editor's own copy: filled from the first paint (an effect does not run on the server, and an
	// empty form that says "Unsaved changes" is a fright), and again whenever a save brings new data.
	const first = untrack(() => data);
	let title = $state(first.doc.title);
	let summary = $state(String(first.meta.summary ?? ''));
	let job = $state<string>(first.meta.job ?? '');
	let level = $state<string>(first.meta.level ?? 'Beginner');
	let order = $state(String(first.meta.order ?? 0));
	let passMark = $state(String(first.meta.quiz?.passMark ?? DEFAULT_PASS_MARK));
	let draw = $state(untrack(asDraw));
	let lessons = $state<EditLesson[]>(untrack(asLessons));
	let questions = $state<EditQuestion[]>(untrack(asQuestions));
	let opened = $state(first.doc.updatedAt);
	$effect.pre(() => {
		if (opened === data.doc.updatedAt) return;
		opened = data.doc.updatedAt;
		title = data.doc.title;
		summary = String(data.meta.summary ?? '');
		job = data.meta.job ?? '';
		level = data.meta.level ?? 'Beginner';
		order = String(data.meta.order ?? 0);
		passMark = String(data.meta.quiz?.passMark ?? DEFAULT_PASS_MARK);
		draw = asDraw();
		lessons = asLessons();
		questions = asQuestions();
	});

	const cleanDraw = (d: string) => (d.trim() === '' ? undefined : Number(d));
	const asMeta = () => ({
		summary,
		job: job || null,
		level,
		order: Number(order),
		lessons: lessons.map(fromEditLesson),
		quiz: {
			passMark: Number(passMark),
			draw: cleanDraw(draw),
			questions: questions.map(fromEditQuestion)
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
				lessons: asLessons().map(fromEditLesson),
				quiz: {
					passMark: Number(data.meta.quiz?.passMark ?? DEFAULT_PASS_MARK),
					draw: cleanDraw(asDraw()),
					questions: asQuestions().map(fromEditQuestion)
				}
			}
		})
	);
	const dirty = $derived(JSON.stringify({ t: title, m: JSON.parse(metaJson) }) !== savedJson);
	const guard = useUnsavedGuard(() => dirty);
	let busy = $state(false);

	// ---- Lessons ---------------------------------------------------------------------------
	const pageFor = (l: EditLesson) => pageOf(data.guides, data.slug, l);
	const titleOf = (l: EditLesson) => pageFor(l)?.title ?? '';
	/** What a lesson may read from: the published guides, and the page it has now. */
	const choicesFor = (l: EditLesson) => [
		...data.guides
			.filter((g) => g.stand === 'live' || g.stand === 'changes' || g.slug === l.guide)
			.map((g) => ({ value: g.slug, label: g.title })),
		// A guide that is archived or renamed away still shows, so the lesson is not lost.
		...(data.guides.some((g) => g.slug === l.guide)
			? []
			: [{ value: l.guide, label: titleOf(l) || `${l.guide} (not found)` }])
	];
	/** The guides that are not in the course yet, the team's own before other courses' lessons. */
	const free = $derived.by(() => {
		const used = new Set(lessons.map((l) => pageFor(l)?.id));
		const rest = data.guides.filter((g) => !used.has(g.id) && g.stand !== 'empty' && !isShelf(g));
		return [...rest].sort((a, b) => Number(a.area === 'course') - Number(b.area === 'course'));
	});
	/** Where an exam question may say it comes from: the lessons, by their permanent ids. */
	const lessonChoices = $derived(
		lessons.map((l, i) => ({
			value: l.id,
			label: titleOf(l) ? `Lesson ${i + 1}: ${titleOf(l)}` : `Lesson ${i + 1}`
		}))
	);

	/** Which lessons are open, by id. Shut to start with. */
	let openLesson = $state<Record<string, boolean>>({});
	let adding = $state(false);
	function move(i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= lessons.length) return;
		[lessons[i], lessons[j]] = [lessons[j], lessons[i]];
	}
	const takeOut = (i: number) => {
		const gone = lessons[i];
		lessons.splice(i, 1);
		toast.show({
			message: `${titleOf(gone) ? `"${titleOf(gone)}"` : `Lesson ${i + 1}`} is out of the course. Its words are kept.`,
			tone: 'ok',
			undo: () => void lessons.splice(Math.min(i, lessons.length), 0, gone)
		});
	};
	function useGuide(g: LessonGuide) {
		const id = lessonIdFrom(g.slug.split('/').pop() ?? '', new Set(lessons.map((l) => l.id)));
		lessons.push({ id, guide: g.slug, minutes: '5', links: [], check: null });
		toast.show({
			message: `"${g.title}" is lesson ${lessons.length}.`,
			tone: 'ok',
			undo: () => {
				const i = lessons.findIndex((l) => l.id === id);
				if (i >= 0) lessons.splice(i, 1);
			}
		});
	}

	/** Opening a lesson's words keeps what is not saved yet first, so nothing is lost on the way. */
	const wordsAt = (g: LessonGuide) =>
		withFrom(`/admin/wiki/${g.id}`, `/admin/courses/${data.slug}`);
	let goNext = '';
	function openWords(e: MouseEvent, g: LessonGuide) {
		if (!dirty || e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		goNext = wordsAt(g);
		publishAfter = false;
		sendForm('course-form');
	}

	// ---- Questions -------------------------------------------------------------------------
	/** A question id nobody in this course (exam pool or any check) is using. */
	function newId() {
		const taken = new Set([
			...questions.map((q) => q.id),
			...lessons.flatMap((l) => (l.check ?? []).map((q) => q.id))
		]);
		const one = () => `q-${Math.random().toString(36).slice(2, 7)}`;
		let id = one();
		while (taken.has(id)) id = one();
		return id;
	}
	let rulesOpen = $state(false);
	/** How the exam works, in words; its two numbers fold away under "Change". */
	const rules = $derived(
		`${passMark || 0}% passes. ${
			Number(draw) > 0 && Number(draw) < questions.length
				? `Each try asks ${draw} of the ${questions.length} questions.`
				: 'Each try asks every question.'
		}`
	);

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
	/** What it still needs before it can go out: as it stands on screen, or as the hub has it. */
	const needs = $derived(
		dirty
			? courseNeeds({ lessons, quiz: { questions } }, data.doc.status === 'published')
			: data.needs
	);
	const acts = $derived(
		barActions(dstate.key, {
			canPublish: true,
			hasPreview: false,
			publishBlocked: needs || undefined
		})
	);
	const sendForm = (id: string) => (document.getElementById(id) as HTMLFormElement).requestSubmit();
	const menu = $derived(
		data.doc.archived
			? []
			: [
					...(data.doc.status === 'published'
						? [{ label: 'See it as a volunteer', href: `/my/learn/c/${data.slug}` }]
						: []),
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

	let problemEl = $state<HTMLElement>();
	const submit: SubmitFunction = ({ action }) => {
		busy = true;
		const chain = publishAfter && action.search.startsWith('?/save');
		return async ({ result, update }) => {
			const ok = result.type === 'success';
			const next = goNext;
			goNext = '';
			if (ok && !next && !chain) {
				toast.show({
					message: (result.data as { message?: string } | undefined)?.message ?? 'Done.',
					tone: 'ok'
				});
			}
			await update({ reset: false });
			busy = false;
			publishAfter = false;
			if (!ok) {
				// The bar stays in view while the page is scrolled: bring why it did not work there too.
				await tick();
				problemEl?.focus();
			} else if (next) await goto(next);
			else if (chain) sendForm('course-publish');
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
	<p class="adm-problem" role="alert" tabindex="-1" bind:this={problemEl}>{form.message}</p>
{/if}

<form id="course-form" method="POST" action="?/save" use:enhance={submit}>
	<HiddenFields values={{ title, meta: metaJson, updatedAt: data.doc.updatedAt }} />
</form>
<form id="course-publish" method="POST" action="?/publish" use:enhance={submit} hidden></form>
<form id="course-archive" method="POST" action="?/archive" use:enhance={submit} hidden></form>
<form id="course-unarchive" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>

<div class="dash">
	<div class="s-8 m-12 stack">
		<Card tour="course-lessons" title="Lessons" figure={lessons.length || undefined}>
			{#if lessons.length}
				<ol class="items">
					{#each lessons as l, i (l.id)}
						{@const g = pageFor(l)}
						{@const waiting = (l.check ?? []).filter((q) => !q.checked).length}
						<li class="wrap">
							<FoldItem
								n={i + 1}
								title={g?.title ?? ''}
								empty="This lesson's page was not found"
								meta={lessonFacts(l)}
								noun="lesson"
								bind:open={() => !!openLesson[l.id], (v) => (openLesson[l.id] = v)}
								first={i === 0}
								last={i === lessons.length - 1}
								onup={() => move(i, -1)}
								ondown={() => move(i, 1)}
								onremove={() => takeOut(i)}
							>
								{#snippet marks()}
									{#if !g}
										<StatusChip label="Pick another" tone="neutral" icon="alert" variant="text" />
									{:else if g.stand === 'empty'}
										<StatusChip label="Not written yet" tone="neutral" icon="edit" variant="text" />
									{:else if g.stand === 'draft'}
										<StatusChip state="state-draft" variant="text" />
									{:else if g.stand === 'changes'}
										<StatusChip state="state-unpublished" variant="text" />
									{/if}
									{#if waiting}
										<StatusChip
											label="{waiting} being checked"
											tone="neutral"
											icon="clock"
											variant="text"
										/>
									{/if}
								{/snippet}
								{#snippet action()}
									{#if g && data.mayWrite}
										<Button
											size="sm"
											variant={g.stand === 'empty' ? 'secondary' : 'quiet'}
											icon="edit"
											href={wordsAt(g)}
											onclick={(e: MouseEvent) => openWords(e, g)}
										>
											{g.stand === 'empty' ? 'Write it' : 'Edit the words'}<span
												class="visually-hidden"
											>
												: {g.title}
											</span>
										</Button>
									{/if}
								{/snippet}
								<LessonFields bind:lesson={lessons[i]} n={i + 1} guides={choicesFor(l)} {newId} />
							</FoldItem>
						</li>
					{/each}
				</ol>
				<div class="add">
					<Button
						type="button"
						variant="secondary"
						icon="plus"
						onclick={() => (adding = true)}
						disabled={lessons.length >= MAX_LESSONS}
					>
						Add a lesson
					</Button>
				</div>
			{:else}
				<EmptyState title="No lessons yet" icon="book">
					A lesson is one short page to read, with a few questions at the end if you like.
					{#snippet action()}
						<Button type="button" icon="plus" onclick={() => (adding = true)}>
							Add the first lesson
						</Button>
					{/snippet}
				</EmptyState>
			{/if}
		</Card>

		<Card tour="course-quiz" title="Final exam" figure={questions.length || undefined}>
			{#if questions.length}
				<div class="rules">
					<p>{rules}</p>
					<Button
						type="button"
						size="sm"
						variant="quiet"
						aria-expanded={rulesOpen}
						onclick={() => (rulesOpen = !rulesOpen)}
					>
						{rulesOpen ? 'Done' : 'Change'}<span class="visually-hidden">: how the exam works</span>
					</Button>
				</div>
			{:else}
				<p class="adm-muted">
					No questions yet. It needs at least one, or nobody could pass this course.
				</p>
			{/if}
			{#if rulesOpen && questions.length}
				<div class="row" transition:expand>
					<Field
						id="course-pass"
						label="Pass mark (percent)"
						type="number"
						min="50"
						max="100"
						bind:value={passMark}
						hint="From 50 to 100. Volunteers can take the exam again."
					/>
					<Field
						id="course-draw"
						label="Questions per try"
						type="number"
						min="1"
						max={Math.max(1, questions.length)}
						bind:value={draw}
						hint="Leave blank to ask every question. A number draws that many at random, a new set each try."
					/>
				</div>
			{/if}
			<div>
				<QuestionsEditor
					bind:questions
					max={MAX_QUESTIONS}
					scope="exam"
					{newId}
					lessons={lessonChoices}
					addLabel="Add a question"
				/>
			</div>
		</Card>
	</div>

	<div class="s-4 m-12 stack">
		<Card tour="course-basics" title="About this course">
			<div class="stack">
				<Field id="course-title" label="Title" bind:value={title} maxlength={120} />
				<Field
					id="course-summary"
					label="In one line"
					type="textarea"
					rows={2}
					bind:value={summary}
					maxlength={300}
					hint="Shown under its title in the library."
				/>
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
					label="Its place in the library"
					type="number"
					min="0"
					max="999"
					bind:value={order}
					hint="Smaller numbers come first."
				/>
			</div>
		</Card>
	</div>
</div>

<LessonAdd
	bind:open={adding}
	bind:summary
	course={{ title, meta: metaJson, updatedAt: data.doc.updatedAt }}
	guides={free}
	mayWrite={data.mayWrite}
	problem={form?.lessonProblem ?? ''}
	onuse={useGuide}
	onwritten={guard.allowLeaving}
/>

<style>
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: var(--s-3);
		padding-top: var(--s-3);
	}
	.items {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.wrap {
		min-width: 0;
	}
	.add {
		margin-top: var(--s-3);
	}
	/* How the exam works, in one quiet line, with the way to change it at its end. */
	.rules {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
	}
	.rules p {
		margin: 0;
		color: var(--ink2);
	}
</style>
