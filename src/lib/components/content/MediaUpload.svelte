<script lang="ts">
	// Add a picture or a video: pick it, describe it, say whether a photo release is on file.
	// For a picture the browser makes the web sizes (1200 and 2400 px wide, never wider than the
	// picture) as JPEGs before anything is sent, so originals never reach the app. A video (MP4,
	// H.264, up to 20 MB) is sent as it is, with a poster: the frame on show in the preview
	// (grabbed by the browser), a library picture, or none. POSTs to ./media/upload.
	import { goto } from '$app/navigation';
	import { rise } from '#lib/motion.js';
	import { Button, Field, FieldGroup } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { pictureForm, posterSmall, VIDEO_BYTES } from '#lib/media-upload.js';
	import { videoOverWords } from '#lib/media-over.js';

	let {
		onDone,
		posterChoices = [],
		pictureOnly = false,
		stayHere = false
	}: {
		/** Called with the new library id once it is stored. */
		onDone?: (id: string) => void;
		/** A picture only (a news cover): no video. */
		pictureOnly?: boolean;
		/** Stay on this page instead of opening the new item in the library. */
		stayHere?: boolean;
		/** Library pictures a video may use as its poster. */
		posterChoices?: { id: string; alt: string; src: string }[];
	} = $props();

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
	let input = $state<HTMLInputElement>();
	let over = $state(false);
	// The field left empty on the last try: its own words sit under it.
	let missing = $state<'' | 'alt' | 'by'>('');
	let posterFrom = $state('frame');
	const POSTER_FROM = $derived([
		{ value: 'frame', label: 'The frame on show in the preview' },
		...(posterChoices.length ? [{ value: 'library', label: 'A picture from the library' }] : []),
		{ value: 'none', label: 'None' }
	]);
	const pictureOptions = $derived([
		{ value: '', label: 'Pick one' },
		...posterChoices.map((c) => ({ value: c.id, label: c.alt }))
	]);
	let posterId = $state('');
	const isVideo = $derived(file?.type === 'video/mp4');

	function pick(f: File | null) {
		problem = '';
		if (preview) URL.revokeObjectURL(preview);
		file = f;
		preview = f ? URL.createObjectURL(f) : '';
		if (pictureOnly && f && !f.type.startsWith('image/'))
			problem = 'Use a JPEG, PNG or WebP picture.';
		else if (f && f.type.startsWith('video/') && f.type !== 'video/mp4')
			problem = 'Use an MP4 video (H.264).';
		else if (f?.type === 'video/mp4' && f.size > VIDEO_BYTES)
			problem = videoOverWords(f.size, VIDEO_BYTES);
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
			if (still) {
				form.append('poster', still, 'poster.jpg');
				for (const [w, b] of await posterSmall(still))
					form.append(`poster-small-${w}`, b, `${w}.webp`);
			}
		}
		if (posterFrom === 'library' && posterId) form.append('posterId', posterId);
		return form;
	}

	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (!file) return (problem = 'Pick a picture or video first.');
		if (isVideo && file.size > VIDEO_BYTES)
			return (problem = videoOverWords(file.size, VIDEO_BYTES));
		if (!alt.trim()) return (missing = 'alt');
		if (release && !releaseBy.trim()) return (missing = 'by');
		busy = true;
		problem = '';
		missing = '';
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
			onDone?.(out.id ?? '');
			if (!stayHere) await goto(`/admin/media/${out.id}`);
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

<form class="up" novalidate onsubmit={send}>
	<!-- svelte-ignore a11y_no_static_element_interactions (a drop target; the button is the keyboard way in) -->
	<div
		class="zone"
		class:over
		class:has={!!file}
		ondragover={(e) => {
			e.preventDefault();
			over = true;
		}}
		ondragleave={() => (over = false)}
		ondrop={(e) => {
			e.preventDefault();
			over = false;
			pick(e.dataTransfer?.files?.[0] ?? null);
		}}
	>
		{#if preview && isVideo}
			<!-- A silent check of the file just picked; pause it on the frame you want as the still. -->
			<!-- svelte-ignore a11y_media_has_caption -->
			<video bind:this={videoEl} class="pv" src={preview} controls muted playsinline></video>
		{:else if preview}
			<img class="pv" src={preview} alt="" />
		{:else}
			<span class="zi" aria-hidden="true"><Icon name="image" size={24} /></span>
		{/if}
		{#if file}<p class="fn">{file.name}</p>{/if}
		<Button variant="secondary" onclick={() => input?.click()}>
			{file ? 'Choose another' : 'Choose a picture or video'}
		</Button>
		<input
			bind:this={input}
			class="visually-hidden"
			type="file"
			tabindex="-1"
			aria-label={pictureOnly ? 'Choose a picture' : 'Choose a picture or video'}
			accept={pictureOnly
				? 'image/jpeg,image/png,image/webp'
				: 'image/jpeg,image/png,image/webp,video/mp4'}
			onchange={(e) => pick(e.currentTarget.files?.[0] ?? null)}
		/>
		{#if !file}
			<p class="zn">
				{pictureOnly
					? 'A JPEG, PNG or WebP picture.'
					: 'A JPEG, PNG or WebP picture, or an MP4 video (H.264) up to 20 MB.'}
			</p>
		{/if}
	</div>

	{#if preview && isVideo}
		<FieldGroup
			label="The still"
			hint="What shows before the video plays. Pause the preview on the frame you want."
		>
			<Field
				type="select"
				id="up-poster-from"
				label="Use as the still"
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
		</FieldGroup>
	{/if}

	<FieldGroup label="What it shows">
		<Field
			id="up-alt"
			label="Description"
			hint="For people who cannot see it. Say what is in it, not that it is a photo or video."
			error={missing === 'alt' && !alt.trim()
				? 'Describe it, so people who cannot see it know what it shows.'
				: null}
			bind:value={alt}
			required
			maxlength={300}
		/>
		<Field id="up-caption" label="Caption" optional bind:value={caption} maxlength={400} />
		<Field
			id="up-credit"
			label={isVideo ? 'Filmed by' : 'Photo by'}
			optional
			bind:value={credit}
			maxlength={120}
		/>
	</FieldGroup>

	<FieldGroup
		label="Permission"
		hint="Public pages can only use pictures and videos with a release on file."
	>
		<Field
			type="checkbox"
			id="up-release"
			label="A photo release is on file for everyone who can be recognised"
			bind:checked={release}
		/>
		{#if release}
			<Field
				id="up-by"
				label="Who approved it"
				hint="The person who checked the releases."
				error={missing === 'by' && !releaseBy.trim() ? 'Say who approved the photo release.' : null}
				bind:value={releaseBy}
				maxlength={80}
			/>
		{/if}
	</FieldGroup>

	{#if problem}<p class="adm-problem" role="alert" in:rise={{ duration: 160, y: 4 }}>
			{problem}
		</p>{/if}
	<Button type="submit" full {busy} busyLabel={isVideo ? 'Adding the video' : 'Adding the picture'}>
		Add to the library
	</Button>
</form>

<style>
	.up {
		display: grid;
		gap: var(--s-5);
	}
	.zone {
		min-width: 0;
		display: grid;
		justify-items: center;
		gap: var(--s-2);
		padding: var(--s-5) var(--s-4);
		border: var(--ring-w-2) dashed var(--ln2);
		border-radius: var(--r-lg);
		background: var(--sf2);
		text-align: center;
	}
	.zone.has {
		border-style: solid;
		border-width: var(--ring-w-1);
		border-color: var(--ln);
	}
	.zone.over {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.zi {
		display: grid;
		place-items: center;
		inline-size: var(--tap);
		block-size: var(--tap);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--acc);
		box-shadow: var(--ring);
	}
	.zn,
	.fn {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.pv {
		width: 100%;
		max-height: 40vh;
		object-fit: contain;
		border-radius: var(--r-sm);
	}
</style>
