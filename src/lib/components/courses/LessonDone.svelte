<script lang="ts">
	// The moment after "Mark done": a short card at the top of the next page saying which lesson
	// you finished and how many are left, with the course as a segmented meter. It rises in
	// (about 200ms; reduced motion gets it without movement) and nothing else on the page moves.
	import Icon from '#lib/components/Icon.svelte';
	import XpEarned from '#lib/components/game/XpEarned.svelte';
	import { SegMeter } from '#lib/components/ui/index.js';
	import { XP_SOURCES } from '#lib/xp.js';

	let {
		n,
		done,
		total,
		toQuiz = false
	}: { n: number; done: number; total: number; toQuiz?: boolean } = $props();

	const left = $derived(Math.max(0, total - done));
	const words = $derived(
		toQuiz && left === 0
			? `${total === 1 ? 'The lesson is' : total === 2 ? 'Both lessons' : `All ${total} lessons`} done. The final exam is the last step.`
			: left === 0
				? 'Every lesson in this course is done.'
				: left === 1
					? 'One more lesson, then the final exam.'
					: `${left} lessons to go, then the final exam.`
	);
</script>

<section class="done" role="status" aria-label="Lesson {n} done">
	<span class="mark" aria-hidden="true"><Icon name="check" size={22} stroke={2.5} /></span>
	<div class="text">
		<p class="head">Lesson {n} done. Nice work.</p>
		<XpEarned points={XP_SOURCES.lesson.points} />
		<p class="sub">{words}</p>
		<SegMeter value={done} max={total} label="Lessons done" />
	</div>
</section>

<style>
	.done {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		padding: var(--s-4) var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--okbg);
		border: 1px solid var(--ok);
		animation: rise var(--dur-3, var(--dur-2)) var(--ease-out) both;
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--ok);
		color: var(--sf);
		animation: pop var(--dur-3) var(--ease-out) var(--dur-1) both;
	}
	.text {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-2);
	}
	.head {
		margin: 0;
		font-weight: var(--w-bold);
		font-size: var(--t-md);
	}
	.sub {
		margin: 0;
		color: var(--ink2);
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	@keyframes pop {
		0% {
			transform: scale(0.6);
		}
		70% {
			transform: scale(1.08);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.done,
		.mark {
			animation: none;
		}
	}
</style>
