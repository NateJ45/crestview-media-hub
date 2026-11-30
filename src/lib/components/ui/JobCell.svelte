<script lang="ts">
	// A job as data in a table or schedule: a solid stripe in the job's colour and the job's
	// name in words. Colour never stands alone. Pass `name` for the words (default: the
	// job's usual name).
	import Icon from '../Icon.svelte';
	import { sem } from '#lib/semantics.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let { job, name }: { job: Job; name?: string } = $props();

	const usual: Record<Job, string> = {
		sound: 'Sound',
		pp: 'ProPresenter',
		stream: 'Stream',
		cam: 'Camera',
		photo: 'Photo',
		video: 'Video'
	};
</script>

<span class="jc" style:--jobc="var(--{job}solid)" style:--jobink="var(--{job})">
	<span class="bar" aria-hidden="true"></span>
	<span class="gl" aria-hidden="true"><Icon name={sem(`job-${job}`).icon} size={17} /></span>
	<span class="nm">{name ?? usual[job]}</span>
</span>

<style>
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
		border-radius: 3px;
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
		font-weight: 650;
		color: var(--jobink);
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
