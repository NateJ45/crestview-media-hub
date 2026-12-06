<script lang="ts">
	// The lead of a course's front page (polish 2026-12-05): ONE card that says where you are and
	// what the course asks. Left, the next thing (the lesson you are on, the final exam, or
	// "Passed") with the course's one segmented meter and the one big button; right (a strip under
	// it on phones), the course facts as label-over-value stats: time, the exam rule and
	// your own best. Calm throughout: an exam not passed yet is never red and nothing counts down.
	// Picks: Canva Design School's course hero (progress and Continue in one band), Magnific's
	// "Episode details" card (facts beside the start button), Coursera's stat strip.
	import { Badge, Button, Card, IconTile, SegMeter } from '#lib/components/ui/index.js';
	import type { CourseProgress } from '#lib/courses.js';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		progress: p,
		tone,
		jobLabel = null,
		level,
		minutes,
		lead,
		lesson,
		quiz,
		tries = 0
	}: {
		progress: CourseProgress;
		tone: Tone | null;
		jobLabel?: string | null;
		level: string;
		/** The whole course's reading time. */
		minutes: number;
		lead: { href: string; label: string };
		/** The lesson you are on (null once the lessons are done). */
		lesson: { n: number; title: string; summary: string; minutes: number } | null;
		quiz: { questions: number; passMark: number; pool?: number };
		tries?: number;
	} = $props();

	const date = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
	const eyebrow = $derived(
		p.passed ? 'Passed' : lesson ? (p.done ? 'Up next' : 'Start here') : 'Final exam next'
	);
	const heading = $derived(
		p.passed
			? 'You passed this course'
			: lesson
				? `Lesson ${lesson.n}: ${lesson.title}`
				: 'Ready for the final exam'
	);
	const words = $derived(
		p.passed
			? `Well done${p.passedAt ? `, on ${date(p.passedAt)}` : ''}. The lessons stay here whenever you want to read them again.`
			: lesson
				? lesson.summary
				: `Every lesson is done. ${quiz.questions} questions, ${quiz.passMark}% passes. Take it as often as you like.`
	);
	const kicker = $derived([jobLabel, `${level} course`].filter(Boolean).join(' · '));
	const examWords = $derived(
		`${quiz.questions} questions${quiz.pool && quiz.pool !== quiz.questions ? ` from ${quiz.pool}` : ''}`
	);
</script>

<Card tour="course-lead" level={2} elevation="lifted" job={tone ?? undefined} label="Where you are">
	<div class="hero">
		<div class="now">
			<p class="kicker">
				{#if tone}<IconTile sem="job-{tone}" size="sm" />{/if}
				<span>{kicker}</span>
			</p>
			<p class="eyebrow">
				<Badge tone={p.passed ? 'ok' : 'info'}>{eyebrow}</Badge>
				{#if lesson && !p.passed}<span>About {lesson.minutes} min</span>{/if}
			</p>
			<h2>{heading}</h2>
			{#if words}<p class="words">{words}</p>{/if}
			<SegMeter
				value={p.done}
				max={p.total}
				label="This course"
				unit="lessons done"
				tone={tone ?? undefined}
				zero="Not started, {p.total} {p.total === 1 ? 'lesson' : 'lessons'} to go"
			/>
			<div class="go">
				<Button size="lg" href={lead.href} iconEnd="arrow-right">{lead.label}</Button>
			</div>
		</div>
		<dl class="facts" aria-label="About this course">
			<div>
				<dt>Reading time</dt>
				<dd>About {minutes} min</dd>
			</div>
			<div>
				<dt>Final exam</dt>
				<dd>{examWords}<span class="sub">{quiz.passMark}% passes, as often as you like</span></dd>
			</div>
			<div>
				<dt>Your best</dt>
				<dd>
					{#if p.best !== null}{p.best}%<span class="sub">
							{tries}
							{tries === 1 ? 'try' : 'tries'}, only you see this
						</span>{:else}Not taken yet<span class="sub">No timer, no limit</span>{/if}
				</dd>
			</div>
		</dl>
	</div>
</Card>

<style>
	.hero {
		display: grid;
		gap: var(--s-6);
	}
	.now {
		display: grid;
		gap: var(--s-4);
		align-content: start;
		min-width: 0;
	}
	.kicker {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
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
	/* Stats: a row each on a phone, three across from 720px, a column beside the lesson from 1024px. */
	.facts {
		margin: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-4) var(--s-5);
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.facts div {
		display: grid;
		gap: var(--s-h);
		align-content: start;
		min-width: 0;
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		text-transform: uppercase;
		letter-spacing: var(--track-caps);
	}
	dd {
		margin: 0;
		display: grid;
		gap: var(--s-h);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	/* A phone: each fact one row, the label at the left and the value at the right. */
	@media (max-width: 719.98px) {
		.facts div {
			grid-template-columns: minmax(0, 1fr) auto;
			gap: var(--s-3);
			align-items: baseline;
		}
		dd {
			font-size: var(--t-md);
			text-align: right;
			justify-items: end;
		}
	}
	@media (min-width: 720px) {
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.hero {
			grid-template-columns: minmax(0, 1fr) minmax(14rem, 18rem);
			gap: var(--s-8);
		}
		.facts {
			grid-template-columns: minmax(0, 1fr);
			padding: 0 0 0 var(--s-6);
			border-top: 0;
			border-left: 1px solid var(--ln);
		}
	}
	/* Under 1024px the page's docked bar holds the one button; the card keeps it from there. */
	@media (max-width: 1023.98px) {
		.go {
			display: none;
		}
	}
</style>
