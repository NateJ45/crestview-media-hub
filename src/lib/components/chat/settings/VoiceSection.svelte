<script lang="ts">
	// Voice settings, one self-contained section (docs/REFERENCE.md "Team chat", "Voice"; DESIGN.md "Chat"). The
	// voice bar opens it in a sheet today; the chat settings menu can slot it in as its Voice page.
	// Device-bound choices (microphone, speaker, talk key, sensitivity) stay in this browser
	// (`cv-voice-device`); push to talk or open mic in crew rooms is the person's own choice, kept in
	// the hub (`voice_prefs`) so it follows them to another device.
	import { onDestroy, untrack } from 'svelte';
	import Field from '../../ui/Field.svelte';
	import Segmented from '../../ui/Segmented.svelte';
	import Button from '../../ui/Button.svelte';
	import { startMicTest, voice } from '#lib/voice-client.svelte.js';
	import { keyLabel, speakingThreshold } from '#lib/voice.js';

	let inputs = $state<{ value: string; label: string }[]>([]);
	let outputs = $state<{ value: string; label: string }[]>([]);
	const canPickOutput =
		typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

	async function listDevices() {
		try {
			const all = await navigator.mediaDevices.enumerateDevices();
			const named = (kind: MediaDeviceKind, word: string) =>
				all
					.filter((d) => d.kind === kind && d.deviceId)
					.map((d, i) => ({ value: d.deviceId, label: d.label || `${word} ${i + 1}` }));
			inputs = [{ value: '', label: 'Default microphone' }, ...named('audioinput', 'Microphone')];
			outputs = [{ value: '', label: 'Default speaker' }, ...named('audiooutput', 'Speaker')];
		} catch {
			// No device list: the defaults are used.
		}
	}
	void listDevices();

	let input = $state(untrack(() => voice.prefs.input));
	let output = $state(untrack(() => voice.prefs.output));
	let sensitivity = $state(untrack(() => String(voice.prefs.sensitivity)));
	let mode = $state(untrack(() => (voice.openMic ? 'open' : 'ptt')));

	$effect(() => {
		if (input !== untrack(() => voice.prefs.input)) voice.setPrefs({ input });
	});
	$effect(() => {
		if (output !== untrack(() => voice.prefs.output)) voice.setPrefs({ output });
	});
	$effect(() => {
		const n = Number(sensitivity);
		if (Number.isFinite(n) && n !== untrack(() => voice.prefs.sensitivity))
			voice.setPrefs({ sensitivity: n });
	});

	// The mic test: a level bar with the "speaking" line on it. Nothing is sent anywhere.
	let level = $state(0);
	let stopTest: (() => void) | null = null;
	let testing = $state(false);
	let testProblem = $state<string | null>(null);
	async function toggleTest() {
		if (testing) {
			stopTest?.();
			stopTest = null;
			testing = false;
			level = 0;
			return;
		}
		testProblem = null;
		try {
			stopTest = await startMicTest(input, (l) => (level = l));
			testing = true;
			void listDevices();
		} catch {
			testProblem =
				'The microphone is blocked or missing. Allow it for this site in your browser settings.';
		}
	}
	onDestroy(() => stopTest?.());
	const linePct = $derived(Math.min(100, speakingThreshold(Number(sensitivity)) * 400));
	const levelPct = $derived(Math.round(level * 100));

	// The push to talk key: press Change, then the key to use.
	let listening = $state(false);
	function pickKey(e: KeyboardEvent) {
		if (!listening) return;
		e.preventDefault();
		e.stopPropagation();
		if (e.code !== 'Escape' && /^[A-Za-z0-9]{1,24}$/.test(e.code)) voice.setPrefs({ key: e.code });
		listening = false;
	}
</script>

<svelte:window onkeydowncapture={pickKey} />

<div class="vs">
	<section class="grp" aria-labelledby="vs-dev">
		<h3 id="vs-dev">Microphone and speaker</h3>
		<Field
			type="select"
			label="Microphone"
			id="vs-input"
			options={inputs.length ? inputs : [{ value: '', label: 'Default microphone' }]}
			bind:value={input}
		/>
		{#if canPickOutput}
			<Field
				type="select"
				label="Speaker or headphones"
				id="vs-output"
				options={outputs.length ? outputs : [{ value: '', label: 'Default speaker' }]}
				bind:value={output}
			/>
		{/if}
		<p class="quiet">These stay on this device.</p>
	</section>

	<section class="grp" aria-labelledby="vs-test">
		<h3 id="vs-test">Mic test</h3>
		<p class="quiet">Talk and watch the bar. Past the line counts as speaking.</p>
		<div
			class="meter"
			role="meter"
			aria-label="Microphone level"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={levelPct}
		>
			<span class="fill" style:width="{levelPct}%"></span>
			<span class="line" style:left="{linePct}%" aria-hidden="true"></span>
		</div>
		<div>
			<Button variant="secondary" icon="mic" onclick={toggleTest}>
				{testing ? 'Stop the test' : 'Test the microphone'}
			</Button>
		</div>
		{#if testProblem}<p class="quiet" role="status">{testProblem}</p>{/if}
		<Field
			type="range"
			label="Input sensitivity"
			id="vs-sens"
			min="0"
			max="100"
			step="5"
			hint="Higher hears quieter voices. Lower ignores more background noise."
			bind:value={sensitivity}
		/>
	</section>

	<section class="grp" aria-labelledby="vs-mode">
		<h3 id="vs-mode">Sunday crew rooms</h3>
		<p class="quiet">
			Team rooms and Leaders use an open mic. In a crew room you hold Talk to speak, unless you
			choose open mic here. This choice follows you to your other devices.
		</p>
		<Segmented
			name="vs-mode"
			legend="In crew rooms"
			options={[
				{ value: 'ptt', label: 'Push to talk' },
				{ value: 'open', label: 'Open mic' }
			]}
			bind:value={mode}
			onchange={(v) => void voice.setOpenMic(v === 'open')}
		/>
		<div class="keyrow">
			<p>
				Talk key on a keyboard: <kbd>{keyLabel(voice.prefs.key)}</kbd>
			</p>
			<Button variant="secondary" size="sm" onclick={() => (listening = true)}>
				{listening ? 'Press a key' : 'Change'}
			</Button>
		</div>
		<p class="quiet">The key talks only when you are not typing.</p>
	</section>
</div>

<style>
	.vs {
		display: grid;
		gap: var(--s-6);
	}
	.grp {
		display: grid;
		gap: var(--s-3);
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.meter {
		position: relative;
		height: var(--s-3);
		overflow: hidden;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
	}
	.fill {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		background: var(--acc);
	}
	.line {
		position: absolute;
		inset-block: 0;
		width: var(--ring-w-2);
		background: var(--ink);
	}
	.keyrow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.keyrow p {
		margin: 0;
		font-size: var(--t-sm);
	}
	kbd {
		padding: 0 var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		font: inherit;
		font-weight: var(--w-semi);
	}
</style>
