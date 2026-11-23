<script lang="ts">
	// Add a picture or a video: pick it, describe it, say whether a photo release is on file.
	// For a picture the browser makes the web sizes (1200 and 2400 px wide, never wider than the
	// picture) as JPEGs before anything is sent, so originals never reach the app. A video (MP4,
	// H.264, up to 20 MB) is sent as it is, with a poster: the frame on show in the preview
	// (grabbed by the browser), a library picture, or none. POSTs to ./media/upload.
	import { goto } from '$app/navigation';
	import { Button, Field } from '#lib/components/ui/index.js';

	let {
		onDone,
		posterChoices = []
	}: {
		onDone?: () => void;
		/** Library pictures a video may use as its poster. */
		posterChoices?: { id: string; alt: string; src: string }[];
	} = $props();

	const WIDTHS = [1200, 2400] as const;
	const VIDEO_BYTES = 20_000_000;
	const TOO_LONG = 'That video is over 20 MB. Trim it or export it smaller, then try again.';
	let file = $state<File | null>(null);
	let preview = $state('');
	let alt = $state('');
	let caption = $state('');
	let credit = $state('');
	let release = $state(false);
	let releaseBy = $state('');
	let busy = $state(false);
	let problem = $state('');
	let videoEl = $state<HTMLVideoElement>();
	let posterFrom = $state('frame');
	const POSTER_FROM = $derived([
		{ value: 'frame', label: 'The frame on show above (pause it where you like)' },
		...(posterChoices.length ? [{ value: 'library', label: 'A picture from the library' }] : []),
		{ value: 'none', label: 'None' }
	]);
	const pictureOptions = $derived([
		{ value: '', label: 'Pick one' },
		...posterChoices.map((c) => ({ value: c.id, label: c.alt }))
	]);
	let posterId = $state('');
	const isVideo = $derived(file?.type === 'video/mp4');

	function pick(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0] ?? null;
		problem = '';
		if (preview) URL.revokeObjectURL(preview);
		file = f;
		preview = f ? URL.createObjectURL(f) : '';
		if (f && f.type.startsWith('video/') && f.type !== 'video/mp4')
			problem = 'Use an MP4 video (H.264).';
		else if (f?.type === 'video/mp4' && f.size > VIDEO_BYTES) problem = TOO_LONG;
	}

	async function shrink(bitmap: ImageBitmap, width: number): Promise<Blob> {
		const w = Math.min(width, bitmap.width);
		const h = Math.round((bitmap.height * w) / bitmap.width);
		const canvas = document.createElement('canvas');
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('canvas');
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(bitmap, 0, 0, w, h);
		return new Promise((ok, no) =>
			canvas.toBlob((b) => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.85)
		);
	}

	/** A JPEG of the frame on show in the preview (about a second in when it has not moved). */
	async function grabFrame(v: HTMLVideoElement): Promise<Blob | null> {
		if (!v.videoWidth) return null;
		if (v.currentTime === 0) {
			await new Promise<void>((ok) => {
				v.addEventListener('seeked', () => ok(), { once: true });
				v.currentTime = Math.min(1, (v.duration || 3) / 3);
			});
		}
		const w = Math.min(2400, v.videoWidth);
		const canvas = document.createElement('canvas');
		canvas.width = w;
		canvas.height = Math.round((v.videoHeight * w) / v.videoWidth);
		const ctx = canvas.getContext('2d');
		if (!ctx) return null;
		ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
		return new Promise((ok) => canvas.toBlob((b) => ok(b), 'image/jpeg', 0.85));
	}

	async function videoForm(f: File): Promise<FormData> {
		const form = new FormData();
		form.append('video', f, f.name);
		if (posterFrom === 'frame' && videoEl) {
			const still = await grabFrame(videoEl);
			if (still) form.append('poster', still, 'poster.jpg');
		}
		if (posterFrom === 'library' && posterId) form.append('posterId', posterId);
		return form;
	}

	async function pictureForm(f: File): Promise<FormData> {
		const bitmap = await createImageBitmap(f);
		const form = new FormData();
		// The widths this picture can fill; a small picture gets one size, its own width.
		const widths = WIDTHS.filter((w, i) => i === 0 || bitmap.width >= w);
		for (const w of widths) {
			form.append(`file-${w}`, await shrink(bitmap, w), `${w}.jpg`);
			form.append(`width-${w}`, String(Math.min(w, bitmap.width)));
		}
		bitmap.close();
		return form;
	}

	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (!file) return (problem = 'Pick a picture or video first.');
		if (isVideo && file.size > VIDEO_BYTES) return (problem = TOO_LONG);
		if (!alt.trim()) return (problem = 'Describe it for people who cannot see it.');
		if (release && !releaseBy.trim()) return (problem = 'Say who approved the photo release.');
		busy = true;
		problem = '';
		try {
			const form = isVideo ? await videoForm(file) : await pictureForm(file);
			form.append('name', file.name);
			form.append('alt', alt);
			form.append('caption', caption);
			form.append('credit', credit);
			if (release) form.append('release', 'on');
			form.append('releaseBy', releaseBy);
			const res = await fetch('/admin/media/upload', { method: 'POST', body: form });
			const out = (await res.json().catch(() => null)) as {
				ok: boolean;
				id?: string;
				message?: string;
			} | null;
			if (!out?.ok) throw new Error(out?.message ?? 'It did not save. Try again.');
			onDone?.();
			await goto(`/admin/media/${out.id}`);
		} catch (err) {
			problem =
				err instanceof Error && err.message.length > 12
					? err.message
					: isVideo
						? 'That video could not be read. Try an MP4 saved as H.264.'
						: 'That picture could not be read. Try a JPEG or PNG.';
		} finally {
			busy = false;
		}
	}
</script>

<form class="up" onsubmit={send}>
	<label class="pick">
		<span class="lab">Picture or video</span>
		<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4" onchange={pick} />
		<span class="adm-muted">Videos: MP4 (H.264), up to 20 MB. A few seconds is plenty.</span>
	</label>
	{#if preview && isVideo}
		<!-- A silent check of the file just picked; pause it on the frame you want as the still. -->
		<!-- svelte-ignore a11y_media_has_caption -->
		<video bind:this={videoEl} class="pv" src={preview} controls muted playsinline></video>
		<Field
			type="select"
			id="up-poster-from"
			label="Still shown before it plays"
			options={POSTER_FROM}
			bind:value={posterFrom}
		/>
		{#if posterFrom === 'library'}
			<Field
				type="select"
				id="up-poster-id"
				label="Which picture"
				options={pictureOptions}
				bind:value={posterId}
			/>
		{/if}
	{:else if preview}
		<img class="pv" src={preview} alt="" />
	{/if}
	<Field
		id="up-alt"
		label={isVideo ? 'Describe the video' : 'Describe the picture'}
		hint="For people who cannot see it. Say what is in it, not that it is a photo or video."
		bind:value={alt}
		required
		maxlength={300}
	/>
	<Field id="up-caption" label="Caption (optional)" bind:value={caption} maxlength={400} />
	<Field
		id="up-credit"
		label={isVideo ? 'Filmed by (optional)' : 'Photo by (optional)'}
		bind:value={credit}
		maxlength={120}
	/>
	<label class="tick">
		<input type="checkbox" bind:checked={release} />
		<span>A photo release is on file for everyone who can be recognised</span>
	</label>
	{#if release}
		<Field id="up-by" label="Who approved it" bind:value={releaseBy} maxlength={80} />
	{/if}
	<p class="adm-muted note">
		Public pages can only use pictures and videos with a release on file.
	</p>
	{#if problem}<p class="adm-problem" role="alert">{problem}</p>{/if}
	<Button type="submit" disabled={busy}>
		{busy ? (isVideo ? 'Adding the video…' : 'Adding the picture…') : 'Add to the library'}
	</Button>
</form>

<style>
	.up {
		display: grid;
		gap: 16px;
	}
	.pick {
		display: grid;
		gap: 6px;
	}
	.lab {
		font-weight: 700;
	}
	.pick input {
		min-height: var(--btn-h-lg);
		font-size: var(--t-base);
	}
	.pv {
		width: 100%;
		max-height: 260px;
		object-fit: contain;
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.tick {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		min-height: 44px;
		font-size: var(--t-base);
		cursor: pointer;
	}
	.tick input {
		width: 24px;
		height: 24px;
		margin-top: 2px;
		flex: none;
		accent-color: var(--acc);
	}
	.note {
		margin: 0;
	}
</style>
