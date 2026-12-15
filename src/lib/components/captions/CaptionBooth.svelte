<script lang="ts">
	// The booth page for live captions (docs/CAPTIONS-PLAN.md): pick the input, start, watch the
	// level, stop. The browser sends about one piece of audio every six seconds; nothing is kept
	// here. Below: the watch and OBS links, and (leaders) the transcripts someone chose to keep.
	import { onDestroy } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Card, EmptyState, Field, PageHeader } from '#lib/components/ui/index.js';
	import { startCapture, type Capture } from '#lib/captions-audio.js';
	import { CAPTION_STATUS_LINE } from '#lib/captions.js';
	import type { CaptionState, KeptTranscript } from '#lib/server/captions.js';

	type Data = {
		state: CaptionState;
		kept: KeptTranscript[] | null;
		canSwitch: boolean;
		linksReady: boolean;
		linkDays: number;
	};
	let { data }: { data: Data } = $props();
	const st = $derived(data.state);
	const run = $derived(st.run);

	let devices = $state<{ id: string; label: string }[]>([]);
	let deviceId = $state('');
	let label = $state('');
	let keep = $state(false);
	let level = $state(0);
	let sending = $state(false);
	let note = $state('');
	let links = $state<{ watch: string; obs: string } | null>(null);
	let capture: Capture | null = null;
	let queued = 0;
	let activeRun = '';

	async function loadDevices() {
		try {
			// Ask once so the inputs carry their names, then let go of the microphone.
			const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
			for (const t of probe.getTracks()) t.stop();
			const all = await navigator.mediaDevices.enumerateDevices();
			devices = all
				.filter((d) => d.kind === 'audioinput')
				.map((d, i) => ({ id: d.deviceId, label: d.label || `Input ${i + 1}` }));
			if (!deviceId && devices.length) deviceId = devices[0].id;
			note = '';
		} catch {
			note = 'The browser did not let this page use an audio input. Allow it in the address bar.';
		}
	}

	const WORDS: Record<string, string> = {
		off: 'Live captions are switched off.',
		'no-run': 'No captions run is open. Start one first.',
		'run-limit': 'Captions have reached the limit for one service.',
		'day-limit': 'Captions have reached the limit for today.',
		ai: 'Captions are paused for a moment.'
	};

	async function post(wav: Uint8Array) {
		if (queued >= 2 || !activeRun) return; // never build a backlog: drop the oldest wait
		queued++;
		try {
			const res = await fetch(`/captions/chunk?run=${encodeURIComponent(activeRun)}`, {
				method: 'POST',
				headers: { 'content-type': 'audio/wav' },
				body: wav as BodyInit
			});
			const out = (await res.json()) as { ok: boolean; reason?: string };
			note = out.ok ? '' : (WORDS[out.reason ?? ''] ?? '');
		} catch {
			note = 'Could not reach the hub. Captions will carry on when it is back.';
		} finally {
			queued--;
		}
	}

	async function begin(runId: string) {
		stop();
		activeRun = runId;
		try {
			capture = await startCapture(
				deviceId || null,
				(w) => void post(w),
				(l) => (level = l)
			);
			sending = true;
		} catch {
			note = 'The input could not be opened. Check it is plugged in and allowed.';
		}
	}

	function stop() {
		capture?.stop();
		capture = null;
		sending = false;
		level = 0;
	}
	onDestroy(stop);

	function copy(text: string) {
		void navigator.clipboard?.writeText(text);
	}
	const when = (iso: string) =>
		new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head><title>Live captions · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col narrow">
	<PageHeader
		title="Live captions"
		lede="Words for the room screen, a phone and the stream, made from the booth's audio."
		back={{ href: '/my/schedule/next', label: 'This Sunday' }}
	/>
	<div class="measure stack">
		<p class="honest">{CAPTION_STATUS_LINE} Nothing is recorded.</p>

		{#if !st.on}
			<Card pad="lg" title="Captions are switched off" level={2}>
				<p>
					{#if st.wanted && !st.ready}
						An admin has switched them on, but the hub's AI service is not set up yet.
					{:else}
						An admin switches them on in the hub. Until then nothing listens and nothing is sent
						anywhere.
					{/if}
				</p>
				{#if data.canSwitch}
					<form method="POST" action="?/switch" use:busyEnhance={{ toast: true }}>
						<input type="hidden" name="on" value="1" />
						<Button type="submit" variant="secondary" size="sm">Switch on</Button>
					</form>
				{/if}
			</Card>
		{:else}
			<Card pad="lg" title={run ? 'Captions are running' : 'Start captions'} level={2}>
				{#if run}
					<p>
						{run.label || 'This run'} started {when(run.startedAt)}.
						{sending ? 'This computer is sending audio.' : 'This computer is not sending audio.'}
					</p>
				{:else}
					<p>
						Choose the booth input (the desk feed), give the run a name if you like, then start. The
						audio goes to the hub's AI service for a few seconds and is dropped.
					</p>
				{/if}

				<div class="row">
					<div class="grow">
						<Field
							label="Input"
							id="cap-input"
							type="select"
							bind:value={deviceId}
							options={devices.length
								? devices.map((d: { id: string; label: string }) => ({
										value: d.id,
										label: d.label
									}))
								: [{ value: '', label: 'Press Find inputs to list the audio inputs' }]}
						/>
					</div>
					<Button variant="secondary" size="sm" onclick={loadDevices}>Find inputs</Button>
				</div>
				<div class="level" aria-hidden={!sending}>
					<meter min="0" max="1" value={level} aria-label="Input level"></meter>
					<span class="small">{sending ? 'Input level' : 'Not listening'}</span>
				</div>
				{#if note}<p class="small" role="status">{note}</p>{/if}
				{#if run?.paused}<p class="small" role="status">{run.paused}</p>{/if}

				{#if !run}
					<form
						method="POST"
						action="?/start"
						class="stack"
						use:busyEnhance={{
							toast: true,
							after: (r) => {
								if (r.type === 'success' && typeof r.data?.run === 'string') void begin(r.data.run);
							}
						}}
					>
						<Field
							label="Name of this run"
							id="cap-label"
							name="label"
							bind:value={label}
							max={80}
							hint="For example, Sunday 10:30."
							optional
						/>
						<Field
							type="checkbox"
							id="cap-keep"
							label="Keep the transcript for the leaders"
							name="keep"
							value="1"
							bind:checked={keep}
							hint="Prayers and names may be spoken, so a kept transcript is for leaders only."
						/>
						<Button type="submit" icon="check">Start captions</Button>
					</form>
				{:else}
					<div class="actions">
						{#if !sending}
							<Button variant="secondary" onclick={() => begin(run.id)}>
								Send audio from here
							</Button>
						{/if}
						<form
							method="POST"
							action="?/stop"
							use:busyEnhance={{ toast: true, after: () => stop() }}
						>
							<input type="hidden" name="run" value={run.id} />
							<Button type="submit" variant="quiet">Stop captions</Button>
						</form>
					</div>
					<form
						method="POST"
						action="?/keep"
						use:busyEnhance={{ toast: true, update: false, after: () => void invalidateAll() }}
					>
						<input type="hidden" name="run" value={run.id} />
						<input type="hidden" name="keep" value={run.keep ? '0' : '1'} />
						<Button type="submit" variant="quiet" size="sm">
							{run.keep ? 'Do not keep the transcript' : 'Keep the transcript'}
						</Button>
					</form>
					<p class="small">
						Keeping holds the last ten minutes and everything after. Without it, words are gone as
						soon as they scroll off.
					</p>
				{/if}
				<p class="small">{st.callsToday} of {st.perDay} audio chunks used today.</p>
			</Card>

			<Card pad="lg" title="Watch and stream" level={2}>
				<p>
					Signed in, anyone on the team can open <a href="/captions/watch">the full-screen view</a>.
					A room screen or OBS cannot sign in, so make links for them. A link only reads captions.
					Links last {data.linkDays} days, and Reset stops every earlier one.
				</p>
				{#if !data.linksReady}
					<p class="small">Link sharing is not switched on yet (docs/SWITCH.md).</p>
				{:else}
					<div class="actions">
						<form
							method="POST"
							action="?/links"
							use:busyEnhance={{
								toast: true,
								update: false,
								after: (r) => {
									if (r.type === 'success' && r.data?.links)
										links = r.data.links as { watch: string; obs: string };
								}
							}}
						>
							<Button type="submit" variant="secondary" size="sm">Make links</Button>
						</form>
						<form
							method="POST"
							action="?/reset"
							use:busyEnhance={{ toast: true, after: () => (links = null) }}
						>
							<Button type="submit" variant="quiet" size="sm">Reset the links</Button>
						</form>
					</div>
					{#if links}
						{#each [['Room screen or phone', links.watch], ['OBS browser source (transparent)', links.obs]] as [name, url] (name)}
							<div class="link">
								<span class="small">{name}</span>
								<div class="row">
									<input class="input grow" readonly value={url} aria-label={name} />
									<Button variant="secondary" size="sm" onclick={() => copy(url)}>Copy</Button>
								</div>
							</div>
						{/each}
					{/if}
				{/if}
			</Card>
		{/if}

		{#if data.canSwitch && st.on}
			<Card pad="lg" title="Switch" level={2}>
				<form method="POST" action="?/switch" use:busyEnhance={{ toast: true }}>
					<input type="hidden" name="on" value="0" />
					<Button type="submit" variant="quiet" size="sm">Switch live captions off</Button>
				</form>
			</Card>
		{/if}

		{#if data.kept}
			<Card pad="lg" title="Kept transcripts" level={2}>
				{#if data.kept.length === 0}
					<EmptyState title="Nothing kept yet" icon="check" kind="nobody">
						When a leader keeps a run's transcript it shows here, for leaders only.
					</EmptyState>
				{:else}
					{#each data.kept as t (t.id)}
						<details class="kept">
							<summary>{t.label || 'Captions'} · {when(t.startedAt)}</summary>
							<p class="text">{t.text}</p>
							<form method="POST" action="?/archive" use:busyEnhance={{ toast: true }}>
								<input type="hidden" name="id" value={t.id} />
								<Button type="submit" variant="quiet" size="sm">Archive</Button>
							</form>
						</details>
					{/each}
				{/if}
			</Card>
		{/if}
	</div>
</div>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.honest {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.small {
		color: var(--ink2);
		font-size: var(--t-sm);
		margin: var(--s-2) 0;
	}
	p {
		margin: var(--s-3) 0;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
	}
	.grow {
		flex: 1 1 14em;
		min-width: 0;
	}
	.level {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: var(--s-3) 0;
	}
	meter {
		flex: 1 1 auto;
		min-width: 0;
		block-size: var(--s-3);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin: var(--s-3) 0;
	}
	.link {
		margin-top: var(--s-4);
	}
	.kept {
		border-top: var(--ring-w-1) solid var(--ring);
		padding: var(--s-3) 0;
	}
	.kept summary {
		cursor: pointer;
		min-block-size: var(--tap);
		display: flex;
		align-items: center;
	}
	.text {
		white-space: pre-wrap;
		font-size: var(--t-read);
		line-height: var(--lh-read);
		max-width: 70ch;
	}
</style>
