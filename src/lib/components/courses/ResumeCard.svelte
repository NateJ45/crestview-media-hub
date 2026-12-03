<script lang="ts">
	// The top of Courses: "Pick up where you left off", when there is a course on the go.
	import { Button, Card, ProgressBar } from '#lib/components/ui/index.js';

	let {
		resume
	}: { resume: { title: string; done: number; total: number; href: string; next: string } } =
		$props();
</script>

<Card title="Pick up where you left off" level={2}>
	<div class="stack">
		<p class="resume-title">{resume.title}</p>
		<ProgressBar value={resume.done} max={resume.total} label="Lessons done" />
		<div>
			<Button href={resume.href} iconEnd="arrow-right">{resume.next}</Button>
		</div>
	</div>
</Card>

<style>
	.resume-title {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
</style>
