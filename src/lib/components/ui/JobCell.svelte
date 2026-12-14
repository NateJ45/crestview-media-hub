<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	import { liveJobNames } from '#lib/job-names.js';
	// A job as data in a table or schedule: a solid stripe in the job's colour and the job's
	// name in words. Colour never stands alone. Pass `name` for the words (default: the
	// job's usual name). Pass `href` to make the cell a link (the job's page): it dims a touch
	// on hover and keeps the focus ring.
	import Icon from '../Icon.svelte';
	import { sem } from '#lib/semantics.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let { job, name, href }: { job: Job; name?: string; href?: string } = $props();

	const usual: Record<Job, string> = liveJobNames({
		sound: 'Sound',
		pp: 'ProPresenter',
		stream: 'Stream',
		cam: 'Camera',
		photo: 'Photo',
		video: 'Video'
	});
</script>

<svelte:element
	this={href ? 'a' : 'span'}
	{href}
	class="jc"
	class:link={!!href}
	style:--jobc="var(--{job}solid)"
	style:--jobink="var(--{job})"
>
	<span class="bar" aria-hidden="true"></span>
	<span class="gl" aria-hidden="true"><Icon name={sem(`job-${job}`).icon} size={17} /></span>
	<span class="nm">{name ? jobName(name) : usual[job]}</span>
</svelte:element>

<style>
	.jc.link {
		color: inherit;
		text-decoration: none;
		border-radius: var(--r-sm);
		transition: opacity var(--dur-2) var(--ease-out);
	}
	/* A 40px cell: the touch target reaches 44px and more without moving the row. */
	.jc.link {
		position: relative;
	}
	.jc.link::after {
		content: '';
		position: absolute;
		inset: calc(-1 * var(--s-1)) 0;
	}
	.jc.link:hover {
		opacity: 0.8;
	}
	@media (prefers-reduced-motion: reduce) {
		.jc.link {
			transition: none;
		}
	}
	.jc {
		display: inline-flex;
		align-items: stretch;
		gap: var(--s-3);
		flex: none;
		inline-size: var(--job-w);
		max-inline-size: 100%;
		min-height: 40px;
		min-width: 0;
		font-size: var(--t-base);
		text-align: left;
		vertical-align: middle;
	}
	.bar {
		flex-shrink: 0;
		width: 5px;
		border-radius: var(--r-hair);
		background: var(--jobc);
	}
	/* A column heading is already a column: only as wide as its words. */
	:global(thead) .jc {
		inline-size: auto;
	}
	.gl {
		display: inline-flex;
		align-self: center;
		margin-right: calc(-1 * var(--s-1));
		color: var(--jobink);
	}
	.nm {
		align-self: center;
		font-weight: var(--w-semi);
		color: var(--jobink);
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
