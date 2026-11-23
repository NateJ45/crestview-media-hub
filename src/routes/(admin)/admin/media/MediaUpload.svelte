<script lang="ts">
	// Add a picture: pick it, describe it, say whether a photo release is on file. The browser
	// makes the web sizes (1200 and 2400 px wide, never wider than the picture) as JPEGs before
	// anything is sent, so originals never reach the app. POSTs to ./media/upload.
	import { goto } from '$app/navigation';
	import { Button, Field } from '#lib/components/ui/index.js';

	let { onDone }: { onDone?: () => void } = $props();

	const WIDTHS = [1200, 2400] as const;
	let file = $state<File | null>(null);
	let preview = $state('');
	let alt = $state('');
	let caption = $state('');
	let credit = $state('');
	let release = $state(false);
	let releaseBy = $state('');
	let busy = $state(false);
	let problem = $state('');

	function pick(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0] ?? null;
		problem = '';
		if (preview) URL.revokeObjectURL(preview);
		file = f;
		preview = f ? URL.createObjectURL(f) : '';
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

	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (!file) return (problem = 'Pick a picture first.');
		if (!alt.trim()) return (problem = 'Describe the picture for people who cannot see it.');
		if (release && !releaseBy.trim()) return (problem = 'Say who approved the photo release.');
		busy = true;
		problem = '';
		try {
			const bitmap = await createImageBitmap(file);
			const form = new FormData();
			// The widths this picture can fill; a small picture gets one size, its own width.
			const widths = WIDTHS.filter((w, i) => i === 0 || bitmap.width >= w);
			for (const w of widths) {
				form.append(`file-${w}`, await shrink(bitmap, w), `${w}.jpg`);
				form.append(`width-${w}`, String(Math.min(w, bitmap.width)));
			}
			bitmap.close();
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
			if (!out?.ok) throw new Error(out?.message ?? 'The picture did not save. Try again.');
			onDone?.();
			await goto(`/admin/media/${out.id}`);
		} catch (err) {
			problem =
				err instanceof Error && err.message.length > 12
					? err.message
					: 'That picture could not be read. Try a JPEG or PNG.';
		} finally {
			busy = false;
		}
	}
</script>

<form class="up" onsubmit={send}>
	<label class="pick">
		<span class="lab">Picture</span>
		<input type="file" accept="image/jpeg,image/png,image/webp" onchange={pick} />
	</label>
	{#if preview}
		<img class="pv" src={preview} alt="" />
	{/if}
	<Field
		id="up-alt"
		label="Describe the picture"
		hint="For people who cannot see it. Say what is in it, not that it is a photo."
		bind:value={alt}
		required
		maxlength={300}
	/>
	<Field id="up-caption" label="Caption (optional)" bind:value={caption} maxlength={400} />
	<Field id="up-credit" label="Photo by (optional)" bind:value={credit} maxlength={120} />
	<label class="tick">
		<input type="checkbox" bind:checked={release} />
		<span>A photo release is on file for everyone who can be recognised</span>
	</label>
	{#if release}
		<Field id="up-by" label="Who approved it" bind:value={releaseBy} maxlength={80} />
	{/if}
	<p class="adm-muted note">Public pages can only use pictures with a release on file.</p>
	{#if problem}<p class="adm-problem" role="alert">{problem}</p>{/if}
	<Button type="submit" disabled={busy}>
		{busy ? 'Adding the picture…' : 'Add to the library'}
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
