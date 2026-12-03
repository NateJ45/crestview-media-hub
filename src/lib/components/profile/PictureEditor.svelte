<script lang="ts">
	// "My picture": pick a photo and crop it to a square in the browser (canvas, re-encoded so
	// no camera details travel), or choose a drawn one. Drag works, and every move also has a
	// slider (WCAG 2.2, 2.5.7). Saves go to the /my/details actions.
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Avatar, Button, Field } from '#lib/components/ui/index.js';
	import Emblem from '#lib/components/ui/Emblem.svelte';
	import { initialOf } from '#lib/components/ui/data-table.js';
	import { busyEnhance, NETWORK_WORDS } from '#lib/forms/enhance.js';
	import { rise } from '#lib/motion.js';
	import {
		AVATAR_TONES,
		cropSquare,
		EMBLEMS,
		PROFILE_LIMITS,
		TONE_WORDS,
		type AvatarTone,
		type EmblemId,
		type Face
	} from '#lib/profiles.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		name,
		face,
		kind,
		hidden
	}: {
		name: string;
		/** What is saved now (null = the plain initial). */
		face: Face | null;
		kind: '' | 'initial' | 'emblem' | 'photo';
		/** A coordinator hid the picture. */
		hidden: boolean;
	} = $props();

	// ---- Photo and crop ----
	let picked = $state<ImageBitmap | null>(null);
	let zoom = $state('1');
	let x = $state('0.5');
	let y = $state('0.5');
	let canvas = $state<HTMLCanvasElement>();
	let saving = $state(false);
	let problem = $state('');
	let input = $state<HTMLInputElement>();

	function draw(target: HTMLCanvasElement, side: number) {
		const ctx = target.getContext('2d');
		if (!ctx || !picked) return;
		const c = cropSquare(picked.width, picked.height, Number(zoom), Number(x), Number(y));
		target.width = side;
		target.height = side;
		ctx.fillStyle = '#fff';
		ctx.fillRect(0, 0, side, side);
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(picked, c.sx, c.sy, c.side, c.side, 0, 0, side, side);
	}
	$effect(() => {
		if (canvas && picked) draw(canvas, PROFILE_LIMITS.big);
	});

	async function pick(e: Event) {
		problem = '';
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		if (!file.type.startsWith('image/') || file.size > PROFILE_LIMITS.pickBytes) {
			problem = 'Pick a photo (JPEG, PNG or WebP) under 20 MB.';
			return;
		}
		try {
			picked = await createImageBitmap(file, { imageOrientation: 'from-image' });
			zoom = '1';
			x = '0.5';
			y = '0.5';
		} catch {
			problem = 'This browser could not open that picture. Try a JPEG or PNG.';
		}
	}

	function cancel() {
		picked = null;
		problem = '';
		if (input) input.value = '';
	}

	// Dragging the picture moves it under the square.
	let from: { px: number; py: number; x: number; y: number } | null = null;
	function down(e: PointerEvent) {
		from = { px: e.clientX, py: e.clientY, x: Number(x), y: Number(y) };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function move(e: PointerEvent) {
		if (!from || !picked || !canvas) return;
		const c = cropSquare(picked.width, picked.height, Number(zoom), 0, 0);
		const perPx = c.side / canvas.clientWidth;
		const slide = (start: number, delta: number, spare: number) =>
			spare > 0 ? String(Math.min(1, Math.max(0, start - (delta * perPx) / spare))) : String(start);
		x = slide(from.x, e.clientX - from.px, picked.width - c.side);
		y = slide(from.y, e.clientY - from.py, picked.height - c.side);
	}

	async function encode(side: number): Promise<Blob> {
		const c = document.createElement('canvas');
		draw(c, side);
		const as = (type: string) => new Promise<Blob | null>((done) => c.toBlob(done, type, 0.85));
		// Some browsers cannot write WebP and hand back a PNG: use JPEG there.
		const webp = await as('image/webp');
		const blob = webp?.type === 'image/webp' ? webp : await as('image/jpeg');
		if (!blob) throw new Error('encode');
		return blob;
	}

	async function savePhoto() {
		if (!picked || saving) return;
		saving = true;
		problem = '';
		try {
			const body = new FormData();
			body.set('big', await encode(PROFILE_LIMITS.big), 'big');
			body.set('small', await encode(PROFILE_LIMITS.small), 'small');
			const res = await fetch('?/photo', {
				method: 'POST',
				body,
				headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await res.text());
			if (result.type === 'success') {
				await invalidateAll();
				cancel();
				toast.show({ message: 'Your picture is saved.', tone: 'ok' });
			} else {
				problem =
					result.type === 'failure' ? String(result.data?.message ?? '') : 'That did not save.';
			}
		} catch {
			problem = NETWORK_WORDS;
		} finally {
			saving = false;
		}
	}

	// ---- Drawn pictures ----
	let style = $state<'initial' | EmblemId>('initial');
	let tone = $state<AvatarTone>('');
	let loadedFrom = '';
	$effect(() => {
		const key = JSON.stringify(face);
		if (key === loadedFrom) return;
		loadedFrom = key;
		style = face?.kind === 'emblem' ? face.emblem : 'initial';
		tone = face && 'tone' in face ? face.tone : '';
	});
	const preview = $derived<Face>(
		style === 'initial' ? { kind: 'initial', tone } : { kind: 'emblem', emblem: style, tone }
	);
	let drawnBusy = $state(false);
	let drawnOpen = $state(false);
	let removing = $state(false);
</script>

<div class="pic">
	<div class="now">
		<Avatar {name} {face} size={96} label="Your picture now" />
		<div class="acts">
			<label class="pickbtn">
				<input
					bind:this={input}
					class="visually-hidden"
					type="file"
					accept="image/jpeg,image/png,image/webp"
					onchange={pick}
				/>
				<span>{kind === 'photo' ? 'Choose another photo' : 'Choose a photo'}</span>
			</label>
			{#if kind}
				<form
					method="POST"
					action="?/removePicture"
					use:busyEnhance={{ busy: (b) => (removing = b), toast: true }}
				>
					<Button type="submit" variant="quiet" busy={removing}>Remove my picture</Button>
				</form>
			{/if}
			<p class="note">JPEG, PNG or WebP, up to 20 MB. It is cropped to a square.</p>
			<p class="note">Only signed-in team members see it. It never goes on the public site.</p>
		</div>
	</div>

	{#if hidden}
		<p class="note-bad" role="status">
			A leader has hidden your picture, so others see your initial. Ask them about it.
		</p>
	{/if}
	{#if problem}<p class="note-bad" role="alert">{problem}</p>{/if}

	{#if picked}
		<div class="crop" transition:rise>
			<canvas
				bind:this={canvas}
				class="view"
				aria-label="The square that will be saved. Drag to move it, or use the sliders."
				onpointerdown={down}
				onpointermove={move}
				onpointerup={() => (from = null)}
				onpointercancel={() => (from = null)}
			></canvas>
			<div class="sliders">
				<Field
					label="Zoom"
					id="crop-zoom"
					type="range"
					min="1"
					max="4"
					step="0.05"
					bind:value={zoom}
				/>
				<Field
					label="Left or right"
					id="crop-x"
					type="range"
					min="0"
					max="1"
					step="0.01"
					bind:value={x}
				/>
				<Field
					label="Up or down"
					id="crop-y"
					type="range"
					min="0"
					max="1"
					step="0.01"
					bind:value={y}
				/>
				<div class="row">
					<Button onclick={savePhoto} busy={saving} icon="check">Save this picture</Button>
					<Button variant="quiet" onclick={cancel}>Cancel</Button>
				</div>
			</div>
		</div>
	{/if}

	<div>
		<Button
			variant="quiet"
			icon={drawnOpen ? 'close' : 'edit'}
			aria-expanded={drawnOpen}
			onclick={() => (drawnOpen = !drawnOpen)}
		>
			{drawnOpen ? 'Close the drawn ones' : 'Or use a drawn one'}
		</Button>
	</div>

	<form
		hidden={!drawnOpen}
		method="POST"
		action="?/drawn"
		class="drawn"
		use:busyEnhance={{ busy: (b) => (drawnBusy = b), toast: true, reset: false }}
	>
		<input type="hidden" name="kind" value={style === 'initial' ? 'initial' : 'emblem'} />
		<input type="hidden" name="emblem" value={style === 'initial' ? '' : style} />
		<fieldset>
			<legend>Shape</legend>
			<div class="tiles">
				<label class="tile">
					<input type="radio" class="visually-hidden" value="initial" bind:group={style} />
					<span class="swatch" aria-hidden="true">{initialOf(name)}</span>
					<span>Initial</span>
				</label>
				{#each EMBLEMS as e (e.id)}
					<label class="tile">
						<input type="radio" class="visually-hidden" value={e.id} bind:group={style} />
						<span class="swatch" aria-hidden="true"><Emblem id={e.id} /></span>
						<span>{e.label}</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<fieldset>
			<legend>Colour</legend>
			<div class="tiles">
				{#each AVATAR_TONES as t (t)}
					<label class="tile">
						<input type="radio" class="visually-hidden" name="tone" value={t} bind:group={tone} />
						<span
							class="dot"
							aria-hidden="true"
							style:--c="var(--{t || 'acc'})"
							style:--bg="var(--{t || 'acc'}bg)"
						></span>
						<span>{TONE_WORDS[t]}</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<div class="row">
			<Avatar {name} face={preview} size={56} label="Preview of the drawn picture" />
			<Button type="submit" variant="secondary" busy={drawnBusy}>Use this one</Button>
		</div>
	</form>
</div>

<style>
	.pic,
	.drawn,
	.sliders {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.now,
	.row,
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.acts {
		flex: 1 1 200px;
		min-width: 0;
	}
	.note {
		flex-basis: 100%;
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.pickbtn {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 1.5px solid var(--ln2);
		border-radius: var(--r-pill);
		font-weight: var(--w-semi);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--ease-out),
			border-color var(--dur-1) var(--ease-out);
	}
	.pickbtn:hover {
		background: var(--sf2);
		border-color: var(--acc);
	}
	.pickbtn:focus-within,
	.tile:focus-within {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 2px;
	}
	.crop {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4);
		align-items: flex-start;
	}
	.view {
		width: min(256px, 100%);
		aspect-ratio: 1;
		border-radius: var(--r-pill);
		background: var(--sf2);
		cursor: grab;
		touch-action: none;
	}
	.sliders {
		flex: 1 1 200px;
	}
	.drawn[hidden] {
		display: none;
	}
	.drawn {
		animation: drawn-in var(--dur-2) var(--ease-out);
	}
	@keyframes drawn-in {
		from {
			opacity: 0;
		}
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		padding: 0;
		margin-bottom: var(--s-2);
		font-weight: var(--w-semi);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
		gap: var(--s-2);
	}
	.tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		padding: var(--s-2) var(--s-1);
		border: 1.5px solid var(--ln);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
		cursor: pointer;
		transition:
			border-color var(--dur-1) var(--ease-out),
			background-color var(--dur-1) var(--ease-out);
	}
	.tile:has(:checked) {
		border-color: var(--acc);
		background: var(--accbg);
		font-weight: var(--w-semi);
	}
	.swatch {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	.dot {
		width: 28px;
		height: 28px;
		border-radius: var(--r-pill);
		background: var(--bg);
		border: 6px solid var(--c);
	}
</style>
