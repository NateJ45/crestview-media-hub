<script lang="ts">
	// One picture: tap the picture to set its focal point (the part that stays in view when a
	// slot crops it), trim the edges, change the words and the photo release, see where it is
	// used, and put back an earlier version. Archive, never delete.
	import { enhance } from '$app/forms';
	import { Badge, Button, Card, Field } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo, fmtStamp } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const m = $derived(data.media);
	// Editable copies, reset whenever the saved picture changes.
	let alt = $state('');
	let caption = $state('');
	let credit = $state('');
	let release = $state(false);
	let releaseBy = $state('');
	let fx = $state(0.5);
	let fy = $state(0.5);
	let trim = $state({ left: 0, top: 0, right: 0, bottom: 0 });
	$effect.pre(() => {
		alt = m.alt;
		caption = m.caption;
		credit = m.credit;
		release = m.releaseOnFile;
		releaseBy = m.releaseBy;
		fx = m.focalX;
		fy = m.focalY;
		const c = m.crop;
		trim = c
			? {
					left: Math.round(c.x * 100),
					top: Math.round(c.y * 100),
					right: Math.round((1 - c.x - c.w) * 100),
					bottom: Math.round((1 - c.y - c.h) * 100)
				}
			: { left: 0, top: 0, right: 0, bottom: 0 };
	});

	let busy = $state(false);
	const done = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};

	function setFocus(e: MouseEvent) {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		fx = Math.round(((e.clientX - r.left) / r.width) * 1000) / 1000;
		fy = Math.round(((e.clientY - r.top) / r.height) * 1000) / 1000;
	}
	function nudge(e: KeyboardEvent) {
		const step = 0.05;
		const keys: Record<string, [number, number]> = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step]
		};
		const d = keys[e.key];
		if (!d) return;
		e.preventDefault();
		fx = Math.min(1, Math.max(0, Math.round((fx + d[0]) * 100) / 100));
		fy = Math.min(1, Math.max(0, Math.round((fy + d[1]) * 100) / 100));
	}

	const ACTION_WORDS = {
		create: 'Added',
		save: 'Changed',
		archive: 'Archived',
		unarchive: 'Brought back',
		restore: 'Restored an earlier version'
	} as const;
</script>

<AdminHeader title="A picture" lede={m.alt} />

<div class="dash">
	<Card class="s-7 m-12" title="The picture">
		<button
			type="button"
			class="focus"
			onclick={setFocus}
			onkeydown={nudge}
			aria-label="Set the focal point. Tap the important part, or use the arrow keys."
		>
			<img
				src={data.image.src}
				srcset={data.image.srcset}
				sizes="(min-width: 1024px) 50vw, 100vw"
				alt={m.alt}
				width={m.width}
				height={m.height}
			/>
			<span
				class="trim"
				style:inset="{trim.top}% {trim.right}% {trim.bottom}% {trim.left}%"
				aria-hidden="true"
			></span>
			<span class="dot" style:left="{fx * 100}%" style:top="{fy * 100}%" aria-hidden="true"></span>
		</button>
		<p class="adm-muted">
			Tap the most important part. When a page shows the picture cropped, that part stays in view. {m.width}
			by {m.height} pixels.
		</p>
		<div class="previews" aria-label="How it crops">
			{#each [['Wide', '16 / 9'], ['Square', '1 / 1'], ['Tall', '3 / 4']] as [label, ratio] (label)}
				<figure>
					<img
						src={data.image.src}
						alt=""
						style:aspect-ratio={ratio}
						style:object-position="{fx * 100}% {fy * 100}%"
					/>
					<figcaption class="adm-muted">{label}</figcaption>
				</figure>
			{/each}
		</div>
	</Card>

	<Card class="s-5 m-12" title="About it">
		<form method="POST" action="?/save" use:enhance={done} class="fields">
			<input type="hidden" name="updatedAt" value={m.updatedAt} />
			<input type="hidden" name="focalX" value={fx} />
			<input type="hidden" name="focalY" value={fy} />
			<Field
				id="m-alt"
				name="alt"
				label="Describe the picture"
				hint="For people who cannot see it."
				bind:value={alt}
				required
				maxlength={300}
			/>
			<Field
				id="m-caption"
				name="caption"
				label="Caption (optional)"
				bind:value={caption}
				maxlength={400}
			/>
			<Field
				id="m-credit"
				name="credit"
				label="Photo by (optional)"
				bind:value={credit}
				maxlength={120}
			/>

			<fieldset class="trims">
				<legend class="lab">Trim the edges (optional)</legend>
				{#each [['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom']] as const as [k, label] (k)}
					<label class="trimrow">
						<span>{label}</span>
						<input type="range" min="0" max="40" step="1" name="trim{label}" bind:value={trim[k]} />
						<span class="adm-count">{trim[k]}%</span>
					</label>
				{/each}
			</fieldset>

			<label class="tick">
				<input type="checkbox" name="release" bind:checked={release} />
				<span>A photo release is on file for everyone who can be recognised</span>
			</label>
			{#if release}
				<Field
					id="m-by"
					name="releaseBy"
					label="Who approved it"
					bind:value={releaseBy}
					maxlength={80}
				/>
			{/if}

			{#if form?.problem}<p class="adm-problem" role="alert">{form.problem}</p>{/if}
			{#if form?.saved}<p class="adm-saved" role="status">{form.saved}</p>{/if}
			<Button type="submit" disabled={busy || m.status === 'archived'}>Save</Button>
			<p class="adm-muted">Last changed {fmtAgo(m.updatedAt)} by {m.updatedBy}.</p>
		</form>
	</Card>

	<Card class="s-6 m-12" title="Where it is used">
		<p class="state">
			{#if m.status === 'archived'}
				<Badge>Archived</Badge>
			{:else if data.ready}
				<Badge tone="ok">Release on file</Badge>
				<span>Approved by {m.releaseBy}{m.releaseAt ? `, ${fmtStamp(m.releaseAt)}` : ''}</span>
			{:else}
				<Badge tone="warn">Needs a release</Badge>
				<span>Public pages cannot use it yet.</span>
			{/if}
		</p>
		<p>{data.usedOn.length ? data.usedOn.join(', ') : 'Not used on any page yet.'}</p>
		<form
			method="POST"
			action={m.status === 'archived' ? '?/unarchive' : '?/archive'}
			use:enhance={done}
		>
			<Button variant="secondary" type="submit" disabled={busy}>
				{m.status === 'archived' ? 'Bring it back' : 'Archive this picture'}
			</Button>
		</form>
	</Card>

	<Card class="s-6 m-12" title="History">
		<ol class="hist">
			{#each data.revisions as r, i (r.id)}
				<li>
					<span>
						<strong>{ACTION_WORDS[r.action]}</strong> by {r.editedBy}, {fmtAgo(r.editedAt)}
						<span class="adm-muted hist-alt">{r.data.alt}</span>
					</span>
					{#if i > 0 && r.action !== 'archive' && r.action !== 'unarchive'}
						<form method="POST" action="?/restore" use:enhance={done}>
							<input type="hidden" name="revision" value={r.id} />
							<Button variant="quiet" type="submit" disabled={busy}>Put this back</Button>
						</form>
					{/if}
				</li>
			{/each}
		</ol>
	</Card>
</div>

<style>
	.focus {
		position: relative;
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		background: var(--sf2);
		border-radius: var(--r-md);
		overflow: hidden;
		cursor: crosshair;
	}
	.focus:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.focus img {
		display: block;
		width: 100%;
		height: auto;
	}
	.trim {
		position: absolute;
		box-shadow: 0 0 0 100vmax color-mix(in srgb, #000 45%, transparent);
		pointer-events: none;
	}
	.dot {
		position: absolute;
		width: 28px;
		height: 28px;
		margin: -14px 0 0 -14px;
		border-radius: 50%;
		border: 3px solid #fff;
		box-shadow: 0 0 0 2px rgb(0 0 0 / 0.55);
		pointer-events: none;
		transition:
			left var(--dur-1) var(--press),
			top var(--dur-1) var(--press);
	}
	.previews {
		display: grid;
		grid-template-columns: 1.6fr 1fr 0.8fr;
		gap: 12px;
		align-items: end;
	}
	.previews figure {
		margin: 0;
	}
	.previews img {
		width: 100%;
		object-fit: cover;
		border-radius: var(--r-sm);
		display: block;
	}
	.fields {
		display: grid;
		gap: 16px;
	}
	.lab {
		font-weight: 700;
		padding: 0;
	}
	.trims {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 4px;
	}
	.trimrow {
		display: grid;
		grid-template-columns: 5rem 1fr 3rem;
		gap: 12px;
		align-items: center;
		min-height: 44px;
	}
	.trimrow input {
		accent-color: var(--acc);
		min-height: 44px;
	}
	.tick {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		min-height: 44px;
		cursor: pointer;
	}
	.tick input {
		width: 24px;
		height: 24px;
		margin-top: 2px;
		flex: none;
		accent-color: var(--acc);
	}
	.state {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.hist {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 8px;
	}
	.hist li {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		align-items: center;
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
	}
	.hist-alt {
		display: block;
	}
	@media (prefers-reduced-motion: reduce) {
		.dot {
			transition: none;
		}
	}
</style>
