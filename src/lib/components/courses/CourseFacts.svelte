<script lang="ts">
	// The course facts, words only, in the narrow column beside the lead: level, lessons,
	// minutes, the job, the quiz rule and your best score. No second button.
	import { Badge, Card } from '#lib/components/ui/index.js';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		level,
		lessons,
		minutes,
		jobLabel,
		tone,
		questions,
		pool,
		passMark,
		best,
		tries
	}: {
		level: string;
		lessons: number;
		minutes: number;
		jobLabel: string | null;
		tone: Tone | null;
		questions: number;
		/** The whole pool when a try draws fewer. */
		pool?: number;
		passMark: number;
		best: number | null;
		tries: number;
	} = $props();
</script>

<Card title="About this course" level={2} pad="md">
	<dl>
		<div>
			<dt>Level</dt>
			<dd>{level}</dd>
		</div>
		<div>
			<dt>Lessons</dt>
			<dd>{lessons}</dd>
		</div>
		<div>
			<dt>Reading</dt>
			<dd>About {minutes} min</dd>
		</div>
		{#if jobLabel && tone}
			<div>
				<dt>Job</dt>
				<dd><Badge {tone}>{jobLabel}</Badge></dd>
			</div>
		{/if}
		<div>
			<dt>Quiz</dt>
			<dd>
				{questions} questions{pool && pool !== questions ? ` drawn from a pool of ${pool}` : ''}, {passMark}%
				to pass, as often as you like
			</dd>
		</div>
		{#if best !== null}
			<div>
				<dt>Best so far</dt>
				<dd>{best}%, {tries} {tries === 1 ? 'try' : 'tries'}</dd>
			</div>
		{/if}
	</dl>
</Card>

<style>
	dl {
		margin: 0;
		display: grid;
		gap: var(--s-3);
	}
	dl > div {
		display: grid;
		grid-template-columns: 6.5rem minmax(0, 1fr);
		gap: var(--s-3);
		align-items: baseline;
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dd {
		margin: 0;
		font-weight: var(--w-semi);
	}
</style>
