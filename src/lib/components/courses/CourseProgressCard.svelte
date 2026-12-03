<script lang="ts">
	// The lead of a course's front page: the lesson you are on as one big card (its title, its
	// one line, minutes), the course's single progress bar and the one big button. States:
	// start here, up next, quiz next, passed. Calm throughout: a quiz not passed yet is never red.
	import { Badge, Button, Card, ProgressBar } from '#lib/components/ui/index.js';
	import type { CourseProgress } from '#lib/courses.js';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		progress: p,
		tone,
		lead,
		lesson,
		quiz
	}: {
		progress: CourseProgress;
		tone: Tone | null;
		lead: { href: string; label: string };
		/** The lesson you are on (null once the lessons are done). */
		lesson: { n: number; title: string; summary: string; minutes: number } | null;
		quiz: { questions: number; passMark: number; pool?: number };
	} = $props();

	const date = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
	const eyebrow = $derived(
		p.passed ? 'Passed' : lesson ? (p.done ? 'Up next' : 'Start here') : 'Quiz next'
	);
	const heading = $derived(
		p.passed
			? 'You passed this course'
			: lesson
				? `Lesson ${lesson.n}: ${lesson.title}`
				: 'The quiz'
	);
	const words = $derived(
		p.passed
			? `Well done${p.passedAt ? `, on ${date(p.passedAt)}` : ''}. The lessons stay here whenever you want to read them again.`
			: lesson
				? lesson.summary
				: `${quiz.questions} questions${quiz.pool && quiz.pool !== quiz.questions ? ` drawn from a pool of ${quiz.pool}` : ''}, ${quiz.passMark}% to pass. Take it as often as you like.`
	);
</script>

<Card tour="course-lead" level={2} elevation="lifted" job={tone ?? undefined} label="Where you are">
	<div class="lead">
		<p class="eyebrow">
			<Badge tone={p.passed ? 'ok' : 'info'}>{eyebrow}</Badge>
			{#if lesson && !p.passed}<span>About {lesson.minutes} min</span>{/if}
		</p>
		<h2>{heading}</h2>
		{#if words}<p class="words">{words}</p>{/if}
		<ProgressBar
			value={p.done}
			max={p.total}
			unit="lessons done"
			label="This course"
			tone={tone ?? undefined}
		/>
		<div class="go">
			<Button size="lg" href={lead.href} iconEnd="arrow-right">{lead.label}</Button>
		</div>
	</div>
</Card>

<style>
	.lead {
		display: grid;
		gap: var(--s-4);
	}
	.eyebrow {
		margin: 0;
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
		overflow-wrap: anywhere;
	}
	.words {
		margin: 0;
		color: var(--ink2);
		max-width: 60ch;
	}
	.go {
		display: flex;
	}
	/* Under 1024px the page's docked bar holds the one button; the card keeps it from there. */
	@media (max-width: 1023.98px) {
		.go {
			display: none;
		}
	}
	@media (max-width: 719.98px) {
		.go :global(.btn),
		.go :global(a) {
			flex: 1;
			justify-content: center;
		}
	}
</style>
