<script lang="ts">
	// One course on a shelf: title, summary, size, and where you are in it. The whole card is the
	// link. Job colour sits beside the job's name; progress has words beside the bar.
	import { Badge, Card, ProgressBar } from '#lib/components/ui/index.js';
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

	const stateTone = $derived(
		progress.state === 'passed' ? 'ok' : progress.state === 'not-started' ? 'neutral' : 'info'
	);
</script>

<Card as="li" {href} job={tone ?? undefined} level={3}>
	<div class="course">
		<p class="tags">
			<Badge tone={stateTone} dot={progress.state === 'passed'}>
				{STATE_WORDS[progress.state]}
			</Badge>
			{#if jobLabel && tone}<Badge {tone}>{jobLabel}</Badge>{/if}
			<span class="meta">{level} · {lessons} lessons · about {minutes} min</span>
		</p>
		<h3 class="title">{title}</h3>
		<p class="summary">{summary}</p>
		<ProgressBar
			value={progress.done}
			max={progress.total}
			label="Lessons done"
			tone={tone ?? undefined}
			status={progress.passed
				? 'Quiz passed'
				: progress.best !== null
					? `Best quiz score ${progress.best}%`
					: undefined}
			statusTone={progress.passed ? 'ok' : 'neutral'}
		/>
	</div>
</Card>

<style>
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
</style>
