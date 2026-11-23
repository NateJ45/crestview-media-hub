<script lang="ts">
	// The top of Courses: "Pick up where you left off" (when there is a course on the go) beside
	// the Churchfront card. Side by side from 1024px, stacked below.
	import { Button, Card, ProgressBar } from '#lib/components/ui/index.js';
	import { CHURCHFRONT } from '#lib/content/churchfront.js';

	let {
		resume
	}: {
		resume: { title: string; done: number; total: number; href: string; next: string } | null;
	} = $props();
</script>

<div class="lead">
	{#if resume}
		<Card title="Pick up where you left off" level={2}>
			<div class="stack">
				<p class="resume-title">{resume.title}</p>
				<ProgressBar value={resume.done} max={resume.total} label="Lessons done" />
				<div>
					<Button href={resume.href} iconEnd="arrow-right">{resume.next}</Button>
				</div>
			</div>
		</Card>
	{/if}
	<Card tone="sky" title="Churchfront: our video training library" level={2}>
		<div class="stack">
			<p class="cf-text">
				Crestview has a Churchfront account, and every one of us can join it for free. It has dozens
				of short video courses on sound, cameras, streaming and lighting, and our courses link to
				the lessons worth watching.
			</p>
			<div class="cf-actions">
				<Button href="/my/learn/churchfront" iconEnd="arrow-right">How to join and use it</Button>
				<Button href={CHURCHFRONT.home} variant="secondary" iconEnd="external">
					Open Churchfront
				</Button>
			</div>
		</div>
	</Card>
</div>

<style>
	.lead {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.lead {
			grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
		}
	}
	.resume-title {
		margin: 0;
		font-size: var(--t-md);
		font-weight: 600;
	}
	.cf-text {
		margin: 0;
		max-width: 62ch;
	}
	.cf-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
</style>
