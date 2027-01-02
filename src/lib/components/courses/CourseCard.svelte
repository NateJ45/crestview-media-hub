<script lang="ts">
	// One course on a shelf: title, summary, size, and where you are in it once you have begun (a
	// course nobody has opened says nothing about progress, and a passed one has no bar left to
	// fill). The whole card is the link. Job colour sits beside the job's name.
	import { Badge, Card, IconTile, ProgressBar } from '#lib/components/ui/index.js';
	import { STATE_WORDS, type CourseProgress } from '#lib/courses.js';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		href,
		title,
		summary,
		level,
		lessons,
		minutes,
		tone,
		jobLabel,
		progress
	}: {
		href: string;
		title: string;
		summary: string;
		level: string;
		lessons: number;
		minutes: number;
		tone: Tone | null;
		jobLabel: string | null;
		progress: CourseProgress;
	} = $props();

	// The state in a word, and nothing when not started (never '0%').
	const stateWord = $derived(progress.state === 'not-started' ? '' : STATE_WORDS[progress.state]);
	const meta = $derived(
		`${level}, ${lessons} ${lessons === 1 ? 'lesson' : 'lessons'}, about ${minutes} min`
	);
	const stateTone = $derived(progress.state === 'passed' ? 'ok' : 'info');
</script>

<li>
	<Card {href} job={tone ?? undefined} level={3}>
		<div class="row">
			<IconTile sem={tone ? `job-${tone}` : 'courses'} />
			<div class="text">
				<h3 class="rtitle">{title}</h3>
				<p class="rmeta">{meta}</p>
			</div>
			{#if stateWord}<span class="rstate">{stateWord}</span>{/if}
		</div>
		<div class="course">
			<p class="tags">
				{#if stateWord}
					<Badge tone={stateTone} dot={progress.state === 'passed'}>{stateWord}</Badge>
				{/if}
				{#if jobLabel && tone}<Badge {tone}>{jobLabel}</Badge>{/if}
				<span class="meta">
					{level} · {lessons}
					{lessons === 1 ? 'lesson' : 'lessons'} · about {minutes} min
				</span>
			</p>
			<h3 class="title">{title}</h3>
			<p class="summary">{summary}</p>
			{#if stateWord && !progress.passed}
				<ProgressBar
					value={progress.done}
					max={progress.total}
					label="Lessons done"
					tone={tone ?? undefined}
					status={progress.best !== null ? `Best exam score ${progress.best}%` : undefined}
				/>
			{/if}
		</div>
	</Card>
</li>

<style>
	/* The item is as tall as its row, and the card fills it. */
	li {
		display: grid;
		min-width: 0;
	}
	/* Phone: one compact row (job icon, title, meta, state word); the full card from 640px. */
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.text {
		flex: 1;
		min-width: 0;
	}
	.rtitle {
		margin: 0;
		font-size: var(--t-base);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.rmeta {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.rstate {
		flex: none;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	@media (min-width: 640px) {
		.row {
			display: none;
		}
	}
	.course {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.tags {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.title {
		margin: 0;
		font-size: var(--t-lg);
		line-height: var(--lh-head);
	}
	.summary {
		margin: 0;
		color: var(--ink2);
	}
	/* Last, so it wins over the flex above: a phone shows the row alone, never both. */
	@media (max-width: 639.98px) {
		.course {
			display: none;
		}
	}
</style>
