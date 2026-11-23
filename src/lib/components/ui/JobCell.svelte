<script lang="ts">
	// A job as data in a table or schedule: a solid stripe in the job's colour and the job's
	// name in words. Colour never stands alone. Pass `name` for the words (default: the
	// job's usual name).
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
	<span class="nm">{name ?? usual[job]}</span>
</span>

<style>
	.jc {
		display: inline-flex;
		align-items: stretch;
		gap: var(--s-3);
		min-height: 40px;
		min-width: 0;
	}
	.bar {
		flex-shrink: 0;
		width: 5px;
		border-radius: 3px;
		background: var(--jobc);
	}
	.nm {
		align-self: center;
		font-weight: 650;
		color: var(--jobink);
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
