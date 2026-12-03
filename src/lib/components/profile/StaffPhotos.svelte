<script lang="ts">
	// Photos for the church staff list, under the ListEditor on /admin/content/staff. One row per
	// person on the list: their picture (or initial), "Add photo" / "Replace photo" and "Remove
	// photo". Picking a file opens a square crop (drag, or the three sliders: WCAG 2.5.7); the
	// browser re-encodes it at the avatar sizes so no camera details travel, the `?/photo` action
	// stores it and hands back an id, and the id is put on the item in the working copy. It goes
	// live with Publish like any other edit. Remove only clears the id: no file is deleted.
	import { deserialize } from '$app/forms';
	import { Avatar, Button, Field } from '#lib/components/ui/index.js';
	import { setField } from '#lib/components/content/list-editor.js';
	import { staffPhotoSrc, type StaffItem } from '#lib/church-staff.js';
	import { NETWORK_WORDS } from '#lib/forms/enhance.js';
	import { cropSquare, PROFILE_LIMITS } from '#lib/profiles.js';
	import { toast } from '#lib/toast.svelte.js';

	let { items = $bindable() }: { items: StaffItem[] } = $props();

	const people = $derived(items.filter((i) => !i.archived && String(i.name ?? '').trim()));

	let editing = $state<string | null>(null);
	let picked = $state<ImageBitmap | null>(null);
	let zoom = $state('1');
	let x = $state('0.5');
	let y = $state('0.5');
	let canvas = $state<HTMLCanvasElement>();
	let saving = $state(false);
	let problem = $state('');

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

	async function pick(id: string, e: Event) {
		problem = '';
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		editing = id;
		picked = null;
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
		editing = null;
		picked = null;
		problem = '';
	}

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

	async function save() {
		if (!picked || !editing || saving) return;
		const id = editing;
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
			if (result.type === 'success' && typeof result.data?.photo === 'string') {
				items = setField(items, id, 'photo', result.data.photo);
				cancel();
				toast.show({ message: 'Photo added to the draft. Publish to show it.', tone: 'ok' });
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

	function remove(id: string) {
		items = setField(items, id, 'photo', '');
		if (editing === id) cancel();
		toast.show({ message: 'Photo removed from the draft. Publish to apply it.', tone: 'ok' });
	}
</script>

{#if people.length}
	<section class="photos" aria-labelledby="staff-photos">
		<h2 id="staff-photos">Photos</h2>
		<p class="lede">
			Optional. A photo shows on the person's card in the team directory, for signed-in team members
			only. Without one the card shows their initial. Photos go live when you publish.
		</p>
		<ul class="list">
			{#each people as p (p.id)}
				{@const name = String(p.name)}
				<li class="row">
					<div class="who">
						<Avatar
							{name}
							size={56}
							face={p.photo ? { kind: 'photo', id: p.photo } : null}
							photoSrc={staffPhotoSrc}
						/>
						<span class="name">{name}</span>
					</div>
					<div class="acts">
						<label class="pickbtn">
							<input
								class="visually-hidden"
								type="file"
								accept="image/jpeg,image/png,image/webp"
								onchange={(e) => pick(p.id, e)}
							/>
							<span>
								{p.photo ? 'Replace photo' : 'Add photo'}
								<span class="visually-hidden"> for {name}</span>
							</span>
						</label>
						{#if p.photo}
							<Button variant="quiet" onclick={() => remove(p.id)}>
								Remove photo<span class="visually-hidden"> for {name}</span>
							</Button>
						{/if}
					</div>
					{#if editing === p.id}
						{#if problem}<p class="bad" role="alert">{problem}</p>{/if}
						{#if picked}
							<div class="crop">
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
										id="sp-zoom"
										type="range"
										min="1"
										max="4"
										step="0.05"
										bind:value={zoom}
									/>
									<Field
										label="Left or right"
										id="sp-x"
										type="range"
										min="0"
										max="1"
										step="0.01"
										bind:value={x}
									/>
									<Field
										label="Up or down"
										id="sp-y"
										type="range"
										min="0"
										max="1"
										step="0.01"
										bind:value={y}
									/>
									<div class="acts">
										<Button onclick={save} busy={saving} icon="check">Use this photo</Button>
										<Button variant="quiet" onclick={cancel}>Cancel</Button>
									</div>
								</div>
							</div>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.photos {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
	}
	.lede {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.list {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		flex: 1 1 12rem;
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.pickbtn {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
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
	.pickbtn:focus-within {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 2px;
	}
	@media (pointer: coarse) {
		.pickbtn {
			min-height: var(--tap);
		}
	}
	.bad {
		flex-basis: 100%;
		margin: 0;
		color: var(--bad, inherit);
		font-size: var(--t-sm);
	}
	.crop {
		display: flex;
		flex-basis: 100%;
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
		display: flex;
		flex: 1 1 200px;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
</style>
