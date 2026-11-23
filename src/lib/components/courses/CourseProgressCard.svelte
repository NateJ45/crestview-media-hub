<script lang="ts">
	// "Your progress" on a course page: the state in words (and when it was passed), the lessons
	// bar, minutes left, and one lead button (start, carry on, take the quiz, read it again).
	import { Badge, Button, Card, ProgressBar } from '#lib/components/ui/index.js';
	import { STATE_WORDS, type CourseProgress } from '#lib/courses.js';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		progress: p,
		tone,
		lead
	}: {
		progress: CourseProgress;
		tone: Tone | null;
		lead: { href: string; label: string };
	} = $props();

	const date = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
</script>

<Card title="Your progress" level={2} job={tone ?? undefined}>
	<div class="stack">
		<p class="state">
			<Badge tone={p.passed ? 'ok' : p.state === 'not-started' ? 'neutral' : 'info'}>
				{STATE_WORDS[p.state]}
			</Badge>
			{#if p.passedAt}<span>on {date(p.passedAt)}</span>{/if}
		</p>
		<ProgressBar value={p.done} max={p.total} label="Lessons done" tone={tone ?? undefined} />
		{#if !p.passed && p.minutesLeft}
			<p class="small">About {p.minutesLeft} minutes of reading left.</p>
		{/if}
		<div><Button href={lead.href} iconEnd="arrow-right">{lead.label}</Button></div>
	</div>
</Card>

<style>
	.state {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
