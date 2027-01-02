<script lang="ts">
	// Edit one course: the basics, the lessons in order (each is a guide, with minutes and up
	// to four extra links), then the quiz. The whole course goes to the server as one JSON
	// field; the server checks it (cleanCourseMeta) and keeps a working copy that volunteers
	// see only once it is published. Lesson ids are made once and never change, so progress
	// keeps pointing at the right lesson when lessons are renamed or moved.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, Field, IconButton, StatusChip } from '#lib/components/ui/index.js';
	import FoldItem from './FoldItem.svelte';
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import {
		COURSE_LEVELS,
		DEFAULT_PASS_MARK,
		MAX_CHECK,
		MAX_LESSONS,
		MAX_LINKS,
		MAX_QUESTIONS
	} from '#lib/courses.js';
	import { useUnsavedGuard } from '#lib/editor/index.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import EditorBar from '../content/EditorBar.svelte';
	import QuestionsEditor from './QuestionsEditor.svelte';
	import {
		blankQuestion,
		fromEditQuestion,
		toEditQuestions,
		type EditQuestion
	} from './question-edit.js';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';

	type Data = import('../../../routes/(admin)/admin/courses/[slug]/$types.js').PageData;
	type Form = import('../../../routes/(admin)/admin/courses/[slug]/$types.js').ActionData;
	let { data, form }: { data: Data; form?: Form } = $props();

	type Lesson = {
		id: string;
		guide: string;
		minutes: string;
		links: { label: string; href: string }[];
		/** The check at the end of the lesson; null = none. An empty one counts as none. */
		check: EditQuestion[] | null;
		/** Added in this editor and not yet saved: its id may still follow the guide picked. */
		fresh?: boolean;
	};

	const rand = () => Math.random().toString(36).slice(2, 7);
	const asLessons = (): Lesson[] =>
		((data.meta.lessons ?? []) as Lesson[]).map((l) => ({
			id: String(l.id ?? ''),
			guide: String(l.guide ?? ''),
			minutes: String(l.minutes ?? '5'),
			links: (l.links ?? []).map((k) => ({ label: k.label, href: k.href })),
			check: l.check ? toEditQuestions((l.check as { questions?: unknown }).questions) : null
		}));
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
	let lessons = $state<Lesson[]>(untrack(asLessons));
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
	const lessonOut = (l: Lesson) => ({
		id: l.id,
		guide: l.guide,
		minutes: Number(l.minutes),
		links: l.links,
		check: l.check?.length ? { questions: l.check.map(fromEditQuestion) } : undefined
	});
	const asMeta = () => ({
		summary,
		job: job || null,
		level,
		order: Number(order),
		lessons: lessons.map(lessonOut),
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
				lessons: asLessons().map(lessonOut),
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

	/** Where an exam question may say it comes from: the lessons, by their permanent ids. */
	const lessonChoices = $derived(
		lessons.map((l, i) => ({
			value: l.id,
			label: l.guide ? `Lesson ${i + 1}: ${guideTitle(l.guide)}` : `Lesson ${i + 1}`
		}))
	);

	function swap<T>(list: T[], i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= list.length) return;
		[list[i], list[j]] = [list[j], list[i]];
	}

	// ---- Lessons ---------------------------------------------------------------------------
	/** Which lessons are open, by id. Shut to start with; a new one opens. */
	let openLesson = $state<Record<string, boolean>>({});
	function addLesson() {
		const id = `lesson-${rand()}`;
		lessons.push({ id, guide: '', minutes: '5', links: [], check: null, fresh: true });
		openLesson[id] = true;
	}
	const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
	/** A lesson row's quiet line: how long, how many links, whether it ends in a check. */
	const lessonFacts = (l: Lesson) =>
		[
			`${Number(l.minutes) || 0} min`,
			l.links.length ? plural(l.links.length, 'link') : '',
			l.check ? `Check of ${plural(l.check.length, 'question')}` : 'No check'
		]
			.filter(Boolean)
			.join(' · ');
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
			const was = l.id;
			l.id = idFor(slug, new Set(lessons.filter((x) => x !== l).map((x) => x.id)));
			// The row is keyed by its id: keep it open under the new one.
			if (l.id !== was) openLesson[l.id] = openLesson[was] ?? true;
		}
	}

	// ---- Questions -------------------------------------------------------------------------
	/** A question id nobody in this course (exam pool or any check) is using. */
	function newId() {
		const taken = new Set([
			...questions.map((q) => q.id),
			...lessons.flatMap((l) => (l.check ?? []).map((q) => q.id))
		]);
		let id = `q-${rand()}`;
		while (taken.has(id)) id = `q-${rand()}`;
		return id;
	}
	function addCheck(l: Lesson) {
		l.check = [blankQuestion(newId())];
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
				Each lesson is a guide, so its words are written in the guide. Here you choose the guides,
				put them in order and add a check. Open a lesson to change it.
			</p>
			<ol class="items">
				{#each lessons as l, i (l.id)}
					{@const waiting = (l.check ?? []).filter((q) => !q.checked).length}
					<li class="wrap">
						<FoldItem
							n={i + 1}
							title={l.guide ? guideTitle(l.guide) : ''}
							empty="Pick the guide for this lesson"
							meta={lessonFacts(l)}
							noun="lesson"
							bind:open={() => !!openLesson[l.id], (v) => (openLesson[l.id] = v)}
							first={i === 0}
							last={i === lessons.length - 1}
							onup={() => swap(lessons, i, -1)}
							ondown={() => swap(lessons, i, 1)}
							onremove={() => lessons.splice(i, 1)}
						>
							{#snippet marks()}
								{#if l.guide && !guideId(l.guide)}
									<StatusChip label="Guide not found" tone="neutral" icon="alert" variant="text" />
								{:else if waiting}
									<StatusChip
										label="{waiting} being checked"
										tone="neutral"
										icon="clock"
										variant="text"
									/>
								{/if}
							{/snippet}
							<div class="stack lesson">
								<div class="pair">
									<Field
										type="select"
										id={`guide-${l.id}`}
										label="Guide"
										value={l.guide}
										onchange={(e: Event) =>
											pickGuide(l, (e.currentTarget as HTMLSelectElement).value)}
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
								</div>
								{#if l.guide}
									<p class="adm-meta">
										{#if guideId(l.guide)}
											The words live in the guide.
											<a href={`/admin/wiki/${guideId(l.guide)}`}>
												Edit the guide<span class="visually-hidden">: {guideTitle(l.guide)}</span>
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
								<section class="part" aria-label="Links for lesson {i + 1}">
									<h3 class="part-h">Links to watch or read</h3>
									{#if l.links.length}
										<ul class="links">
											{#each l.links as k, n (n)}
												<li class="link">
													<Field
														id={`lbl-${l.id}-${n}`}
														label="Link {n + 1}: a few words"
														hideLabel
													>
														{#snippet children(a)}
															<input
																class="input"
																type="text"
																maxlength="120"
																placeholder="A few words"
																bind:value={k.label}
																{...a}
															/>
														{/snippet}
													</Field>
													<Field
														id={`href-${l.id}-${n}`}
														label="Link {n + 1}: address"
														hideLabel
														bind:value={k.href}
														placeholder="https://"
														inputmode="url"
													/>
													<IconButton
														icon="close"
														label="Remove link {n + 1} of lesson {i + 1}"
														onclick={() => l.links.splice(n, 1)}
													/>
												</li>
											{/each}
										</ul>
									{/if}
									<div>
										<Button
											type="button"
											variant="quiet"
											icon="plus"
											disabled={l.links.length >= MAX_LINKS}
											onclick={() => l.links.push({ label: '', href: '' })}
										>
											Add a link<span class="visually-hidden"> to lesson {i + 1}</span>
										</Button>
									</div>
								</section>
								<section class="part" aria-label="Check for lesson {i + 1}">
									<h3 class="part-h">Check at the end</h3>
									{#if l.check}
										<p class="adm-meta">3 to 6 short questions; passing it ticks the lesson.</p>
										<QuestionsEditor
											bind:questions={l.check}
											max={MAX_CHECK}
											scope={l.id}
											{newId}
											subject="check question"
											addLabel="Add a check question"
										/>
										<div>
											<Button type="button" variant="quiet" onclick={() => (l.check = null)}>
												Remove the check<span class="visually-hidden"> from lesson {i + 1}</span>
											</Button>
										</div>
									{:else}
										<p class="adm-meta">No check yet. Without one, reading the lesson ticks it.</p>
										<div>
											<Button type="button" variant="quiet" icon="plus" onclick={() => addCheck(l)}>
												Add a check<span class="visually-hidden"> to lesson {i + 1}</span>
											</Button>
										</div>
									{/if}
								</section>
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
					onclick={addLesson}
					disabled={lessons.length >= MAX_LESSONS}
				>
					Add a lesson
				</Button>
			</div>
		</Card>

		<Card tour="course-quiz" title="Final exam" figure={`${questions.length}`}>
			<div class="stack">
				<div class="row">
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
						hint="Leave blank to ask every question. A number draws that many at random from the pool below, a new set each try."
					/>
				</div>
			</div>
			<h3 class="part-h pool">The question pool</h3>
			<QuestionsEditor
				bind:questions
				max={MAX_QUESTIONS}
				scope="exam"
				{newId}
				lessons={lessonChoices}
				addLabel="Add a question"
			/>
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
		gap: var(--s-2);
	}
	.wrap {
		min-width: 0;
	}
	.lesson {
		padding-top: var(--s-2);
	}
	/* The guide gets the width; minutes is a short number beside it. */
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 10rem);
		gap: var(--s-3);
		align-items: start;
	}
	.part {
		display: grid;
		gap: var(--s-2);
		padding-top: var(--s-4);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.part-h {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.pool {
		margin-top: var(--s-5);
	}
	/* One grid for every link, so the words, the addresses and Remove each keep a column. */
	.links {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) max-content;
		gap: var(--s-2) var(--s-3);
		align-items: center;
	}
	.link {
		display: grid;
		grid-template-columns: subgrid;
		grid-column: 1 / -1;
		align-items: center;
	}
	.add {
		margin-top: var(--s-3);
	}
	@media (max-width: 639.98px) {
		.pair {
			grid-template-columns: minmax(0, 1fr);
		}
		.links {
			grid-template-columns: minmax(0, 1fr) max-content;
		}
		/* A link's words and address stack; Remove sits beside the pair. */
		.link > :global(:nth-child(2)) {
			grid-column: 1;
			grid-row: 2;
		}
		.link > :global(:nth-child(3)) {
			grid-column: 2;
			grid-row: 1 / span 2;
		}
	}
</style>
