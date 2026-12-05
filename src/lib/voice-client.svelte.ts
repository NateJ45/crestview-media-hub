// Voice rooms in the browser (docs/REFERENCE.md "Team chat", "Voice"; DESIGN.md "Chat"). Plain WebRTC, no SDK:
// one RTCPeerConnection per call to Cloudflare's SFU, which sends our microphone up and the others'
// down. The browser talks only to the hub (/my/chat/voice); the hub holds the SFU token and the
// session ids. Audio only: getUserMedia never asks for video and nothing adds a video track.
//
// One call at a time, kept here so it survives moving between chat screens. It lives while a voice
// surface is on screen (the chat frame, or the live cue screen's Talk button): leaving those leaves
// the call, so a microphone is never open on a page with no controls.
//
// The room's socket carries {type:'voice', room, rev} only; on a nudge (or every 20 seconds) the
// page asks the hub who is in, then asks for the new people's sound and drops the leavers'.
import { browser } from '$app/env';
import {
	DEFAULT_DEVICE_PREFS,
	DEVICE_PREFS_KEY,
	callChanges,
	qualityWord,
	readDevicePrefs,
	rms,
	speakingThreshold,
	typingIn,
	usesPushToTalk,
	type DeviceVoicePrefs,
	type Quality,
	type VoicePerson
} from './voice.js';

const API = '/my/chat/voice';
const POLL_MS = 20_000;
const BEAT_MS = 60_000;
const STATS_MS = 5_000;
const METER_MS = 120;
const ICE_WAIT_MS = 2_500;

type Status = 'idle' | 'asking' | 'connecting' | 'connected';

const BLOCKED =
	'The microphone is blocked. Allow it for this site in your browser settings, then try again.';
const NO_MIC = 'No microphone was found. Plug one in or pick another in voice settings.';
const FAILED = 'Voice could not connect. Try again in a moment.';

async function post(body: Record<string, unknown>, keepalive = false) {
	return fetch(API, {
		method: 'POST',
		headers: { 'content-type': 'application/json', accept: 'application/json' },
		body: JSON.stringify(body),
		keepalive
	});
}

/** Wait for ICE gathering (a short cap: Cloudflare's SFU answers with its own candidates). */
function iceDone(pc: RTCPeerConnection): Promise<void> {
	if (pc.iceGatheringState === 'complete') return Promise.resolve();
	return new Promise((resolve) => {
		const t = setTimeout(done, ICE_WAIT_MS);
		function done() {
			clearTimeout(t);
			pc.removeEventListener('icegatheringstatechange', check);
			resolve();
		}
		function check() {
			if (pc.iceGatheringState === 'complete') done();
		}
		pc.addEventListener('icegatheringstatechange', check);
	});
}

class VoiceClient {
	/** The room this person is in, or null. */
	room = $state<string | null>(null);
	label = $state('');
	status = $state<Status>('idle');
	quality = $state<Quality>('Connecting');
	muted = $state(false);
	deafened = $state(false);
	/** Push to talk in this call (crew rooms by default). */
	ptt = $state(false);
	/** Holding Talk (or the talk key) right now. */
	talking = $state(false);
	/** The person's own choice: open mic in crew rooms (stored in the hub). */
	openMic = $state(false);
	/** A calm line under the controls when something went wrong. */
	problem = $state<string | null>(null);
	/** "Voice is resting until the 1st." while the month's minutes are used. */
	resting = $state<string | null>(null);
	/** Who is in each watched room's call. */
	people = $state<Record<string, VoicePerson[]>>({});
	/** Speaking now, by person id ('me' for this person). */
	speaking = $state<Record<string, boolean>>({});
	prefs = $state<DeviceVoicePrefs>(DEFAULT_DEVICE_PREFS);
	/** The call's own view (tiles and the control dock) in its room, opened on join. */
	stageOpen = $state(true);

	#watched: string[] = [];
	#base: string | undefined;
	#surfaces = new Map<symbol, string | null>();
	#pc: RTCPeerConnection | null = null;
	#stream: MediaStream | null = null;
	#mid = '';
	/** Person id to the mid their sound arrives on. */
	#have = new Map<string, string>();
	#audio = new Map<string, HTMLAudioElement>();
	#ctx: AudioContext | null = null;
	#analysers = new Map<string, AnalyserNode>();
	#timers: ReturnType<typeof setInterval>[] = [];
	#poll: ReturnType<typeof setInterval> | undefined;
	#ws: WebSocket | null = null;
	#queue: Promise<unknown> = Promise.resolve();
	#lost = { lost: 0, got: 0 };
	#mutedBeforeDeafen = false;

	constructor() {
		if (!browser) return;
		try {
			this.prefs = readDevicePrefs(localStorage.getItem(DEVICE_PREFS_KEY));
		} catch {
			// Storage blocked: the defaults.
		}
		window.addEventListener('pagehide', () => {
			if (this.room) void post({ op: 'leave', room: this.room }, true).catch(() => {});
		});
	}

	// ---------- surfaces and the room list ----------

	/**
	 * A screen with voice controls is showing. `only` limits it to one room's call (the live cue
	 * screen's crew voice). Returns the release; when no surface left on screen can control the
	 * current call, the call is left.
	 */
	mount(only: string | null = null): () => void {
		const token = Symbol('surface');
		this.#surfaces.set(token, only);
		const tidy = () =>
			setTimeout(() => this.room && !this.#controlled(this.room) && this.leave(), 400);
		tidy();
		return () => {
			this.#surfaces.delete(token);
			tidy();
		};
	}

	#controlled(room: string) {
		for (const only of this.#surfaces.values()) if (only === null || only === room) return true;
		return false;
	}

	/** The rooms whose calls the rail shows (the layout's `voice.rooms`). */
	watch(rooms: string[], realtimeUrl: string | undefined): () => void {
		this.#watched = rooms;
		this.#base = realtimeUrl;
		void this.refresh();
		clearInterval(this.#poll);
		this.#poll = setInterval(() => {
			if (document.visibilityState === 'visible') void this.refresh();
		}, POLL_MS);
		return () => clearInterval(this.#poll);
	}

	async refresh(): Promise<void> {
		const ids = [...new Set([...this.#watched, ...(this.room ? [this.room] : [])])];
		const q = new URLSearchParams({ rooms: ids.join(',') });
		if (this.room) q.set('in', this.room);
		try {
			const res = await fetch(`${API}?${q}`, { headers: { accept: 'application/json' } });
			if (!res.ok) return;
			const d = (await res.json()) as {
				rooms: Record<string, VoicePerson[]>;
				resting: string | null;
				openMic: boolean;
				ticket: string | null;
			};
			this.people = d.rooms;
			this.resting = d.resting;
			this.openMic = d.openMic;
			if (this.room && d.ticket && !this.#ws) this.#connect(d.ticket);
			if (this.room) this.#sync();
		} catch {
			// Offline: the next poll tries again.
		}
	}

	#connect(ticket: string) {
		if (!this.#base) return;
		try {
			this.#ws = new WebSocket(
				`${this.#base.replace(/\/ws$/, '/chat')}?ticket=${encodeURIComponent(ticket)}`
			);
		} catch {
			return;
		}
		this.#ws.onmessage = (e) => {
			try {
				const m = JSON.parse(String(e.data));
				if (m.type === 'voice' && m.room === this.room) void this.refresh();
			} catch {
				// Not ours.
			}
		};
		this.#ws.onclose = () => (this.#ws = null);
	}

	// ---------- joining and leaving ----------

	async join(room: string, label: string): Promise<void> {
		if (this.room === room || this.status === 'asking' || this.status === 'connecting') return;
		if (!this.#controlled(room)) return;
		if (this.room) await this.leave();
		this.problem = null;
		this.status = 'asking';
		let stream: MediaStream;
		try {
			stream = await navigator.mediaDevices.getUserMedia({
				audio: {
					deviceId: this.prefs.input ? { ideal: this.prefs.input } : undefined,
					echoCancellation: true,
					noiseSuppression: true,
					autoGainControl: true
				},
				video: false
			});
		} catch (e) {
			this.status = 'idle';
			this.problem = (e as DOMException)?.name === 'NotFoundError' ? NO_MIC : BLOCKED;
			return;
		}
		this.status = 'connecting';
		this.quality = 'Connecting';
		this.#stream = stream;
		this.ptt = usesPushToTalk(room, this.openMic);
		this.talking = false;
		this.muted = false;
		this.deafened = false;
		this.#applyMic();
		const pc = new RTCPeerConnection({
			iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
			bundlePolicy: 'max-bundle'
		});
		this.#pc = pc;
		pc.ontrack = (ev) => this.#onTrack(ev);
		pc.onconnectionstatechange = () => {
			if (pc !== this.#pc) return;
			if (pc.connectionState === 'connected') this.status = 'connected';
			if (pc.connectionState === 'disconnected') this.quality = 'Reconnecting';
			if (pc.connectionState === 'failed') {
				this.problem = FAILED;
				void this.leave();
			}
		};
		try {
			const [track] = stream.getAudioTracks();
			const tr = pc.addTransceiver(track, { direction: 'sendonly' });
			await pc.setLocalDescription(await pc.createOffer());
			await iceDone(pc);
			this.#mid = tr.mid ?? '';
			const res = await post({
				op: 'join',
				room,
				sdp: pc.localDescription?.sdp,
				mid: this.#mid
			});
			const d = (await res.json().catch(() => ({}))) as {
				ok?: boolean;
				sdp?: string;
				ticket?: string | null;
				words?: string;
				reason?: string;
			};
			if (!res.ok || !d.ok || !d.sdp) {
				if (d.reason === 'resting') this.resting = d.words ?? null;
				this.problem = d.reason === 'resting' ? null : (d.words ?? FAILED);
				this.#cleanup();
				return;
			}
			await pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
			this.room = room;
			this.label = label;
			this.stageOpen = true;
			if (d.ticket) this.#connect(d.ticket);
			this.#startMeters();
			this.#timers.push(setInterval(() => void this.#beat(), BEAT_MS));
			this.#timers.push(setInterval(() => void this.#stats(), STATS_MS));
			window.addEventListener('keydown', this.#keyDown);
			window.addEventListener('keyup', this.#keyUp);
			window.addEventListener('blur', this.#release);
			await this.refresh();
		} catch {
			this.problem = FAILED;
			this.#cleanup();
		}
	}

	async leave(): Promise<void> {
		const room = this.room;
		this.#cleanup();
		if (room) await post({ op: 'leave', room }, true).catch(() => {});
		void this.refresh();
	}

	#cleanup() {
		for (const t of this.#timers) clearInterval(t);
		this.#timers = [];
		window.removeEventListener('keydown', this.#keyDown);
		window.removeEventListener('keyup', this.#keyUp);
		window.removeEventListener('blur', this.#release);
		this.#stream?.getTracks().forEach((t) => t.stop());
		this.#stream = null;
		try {
			this.#pc?.close();
		} catch {
			// Already closed.
		}
		this.#pc = null;
		for (const a of this.#audio.values()) {
			a.pause();
			a.srcObject = null;
		}
		this.#audio.clear();
		this.#analysers.clear();
		void this.#ctx?.close().catch(() => {});
		this.#ctx = null;
		this.#ws?.close(1000, 'bye');
		this.#ws = null;
		this.#have.clear();
		this.#lost = { lost: 0, got: 0 };
		this.room = null;
		this.status = 'idle';
		this.talking = false;
		this.speaking = {};
	}

	// ---------- other people's sound ----------

	/** Bring the call in line with who is in it. One change at a time, in order. */
	#sync() {
		this.#queue = this.#queue.then(() => this.#syncNow()).catch(() => {});
	}

	async #syncNow() {
		const room = this.room;
		const pc = this.#pc;
		if (!room || !pc) return;
		const { want, gone } = callChanges(this.people[room] ?? [], this.#have);
		if (gone.length) {
			for (const g of gone) {
				this.#have.delete(g.id);
				const a = this.#audio.get(g.id);
				a?.pause();
				this.#audio.delete(g.id);
				this.#analysers.delete(g.id);
			}
			await post({ op: 'drop', room, mids: gone.map((g) => g.mid) }).catch(() => {});
		}
		if (!want.length) return;
		const res = await post({ op: 'pull', room, have: [...this.#have.keys()] });
		if (!res.ok || pc !== this.#pc) return;
		const d = (await res.json()) as { offer: string | null; tracks: { mid: string; id: string }[] };
		for (const t of d.tracks) this.#have.set(t.id, t.mid);
		if (!d.offer) return;
		await pc.setRemoteDescription({ type: 'offer', sdp: d.offer });
		await pc.setLocalDescription(await pc.createAnswer());
		await post({ op: 'answer', room, sdp: pc.localDescription?.sdp });
	}

	#onTrack(ev: RTCTrackEvent) {
		if (ev.track.kind !== 'audio') return;
		const mid = ev.transceiver.mid;
		const id = [...this.#have.entries()].find(([, m]) => m === mid)?.[0];
		if (!id) return;
		const stream = new MediaStream([ev.track]);
		const a = new Audio();
		a.autoplay = true;
		a.srcObject = stream;
		a.muted = this.deafened;
		this.#sink(a);
		void a.play().catch(() => {});
		this.#audio.set(id, a);
		this.#analyse(id, stream);
	}

	#sink(a: HTMLAudioElement) {
		const out = this.prefs.output;
		const el = a as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
		if (out && el.setSinkId) void el.setSinkId(out).catch(() => {});
	}

	// ---------- speaking rings ----------

	#analyse(id: string, stream: MediaStream) {
		try {
			this.#ctx ??= new AudioContext();
			const src = this.#ctx.createMediaStreamSource(stream);
			const an = this.#ctx.createAnalyser();
			an.fftSize = 512;
			src.connect(an);
			this.#analysers.set(id, an);
		} catch {
			// No Web Audio: no rings, the call still works.
		}
	}

	#startMeters() {
		if (this.#stream) this.#analyse('me', this.#stream);
		const frame = new Uint8Array(512);
		this.#timers.push(
			setInterval(() => {
				const limit = speakingThreshold(this.prefs.sensitivity);
				const next: Record<string, boolean> = {};
				for (const [id, an] of this.#analysers) {
					an.getByteTimeDomainData(frame);
					const loud = rms(frame) > limit;
					if (id === 'me' ? loud && this.#micLive() : loud && !this.deafened) next[id] = true;
				}
				const before = this.speaking;
				const same =
					Object.keys(next).length === Object.keys(before).length &&
					Object.keys(next).every((k) => before[k]);
				if (!same) this.speaking = next;
			}, METER_MS)
		);
	}

	// ---------- the controls ----------

	#micLive() {
		return !this.muted && !this.deafened && (!this.ptt || this.talking);
	}

	#applyMic() {
		const live = this.#micLive();
		this.#stream?.getAudioTracks().forEach((t) => (t.enabled = live));
	}

	toggleMute() {
		if (this.deafened) {
			this.toggleDeafen();
			return;
		}
		this.muted = !this.muted;
		this.#applyMic();
		void this.#beat();
	}

	toggleDeafen() {
		this.deafened = !this.deafened;
		if (this.deafened) {
			this.#mutedBeforeDeafen = this.muted;
			this.muted = true;
		} else this.muted = this.#mutedBeforeDeafen;
		for (const a of this.#audio.values()) a.muted = this.deafened;
		this.#applyMic();
		void this.#beat();
	}

	/** Push to talk: hold to speak. */
	talk(on: boolean) {
		if (!this.room || !this.ptt) return;
		this.talking = on;
		this.#applyMic();
	}

	/** Open mic in crew rooms: the person's own choice, kept in the hub. */
	async setOpenMic(on: boolean) {
		this.openMic = on;
		await post({ op: 'prefs', openMic: on }).catch(() => {});
		if (this.room) {
			this.ptt = usesPushToTalk(this.room, on);
			this.talking = false;
			this.#applyMic();
		}
	}

	/** Device settings (this browser only). */
	setPrefs(p: Partial<DeviceVoicePrefs>) {
		this.prefs = { ...this.prefs, ...p };
		try {
			localStorage.setItem(DEVICE_PREFS_KEY, JSON.stringify(this.prefs));
		} catch {
			// Storage blocked: kept for this visit.
		}
		if (p.output !== undefined) for (const a of this.#audio.values()) this.#sink(a);
		if (p.input !== undefined && this.#stream && this.#pc) void this.#swapInput();
	}

	async #swapInput() {
		try {
			const s = await navigator.mediaDevices.getUserMedia({
				audio: {
					deviceId: this.prefs.input ? { exact: this.prefs.input } : undefined,
					echoCancellation: true,
					noiseSuppression: true,
					autoGainControl: true
				},
				video: false
			});
			const [track] = s.getAudioTracks();
			const sender = this.#pc?.getSenders().find((x) => x.track?.kind === 'audio');
			await sender?.replaceTrack(track);
			this.#stream?.getTracks().forEach((t) => t.stop());
			this.#stream = s;
			this.#analysers.delete('me');
			this.#analyse('me', s);
			this.#applyMic();
		} catch {
			this.problem = NO_MIC;
		}
	}

	#keyDown = (e: KeyboardEvent) => {
		if (!this.ptt || e.code !== this.prefs.key || e.repeat) return;
		const el = document.activeElement;
		if (typingIn(el)) return;
		// A focused control keeps its key, except the Talk button itself.
		if (
			el?.closest('button, a, [role="button"], [role="slider"]') &&
			!el.closest('[data-voice-talk]')
		)
			return;
		e.preventDefault();
		this.talk(true);
	};

	#keyUp = (e: KeyboardEvent) => {
		if (e.code !== this.prefs.key || !this.talking) return;
		e.preventDefault();
		this.talk(false);
	};

	#release = () => this.talk(false);

	async #beat() {
		const room = this.room;
		if (!room) return;
		try {
			const res = await post({ op: 'beat', room, muted: this.muted });
			if (!res.ok) return;
			const d = (await res.json()) as { in: boolean; reason?: string; words?: string | null };
			if (!d.in && this.room === room) {
				if (d.reason === 'resting') this.resting = d.words ?? null;
				this.#cleanup();
				void this.refresh();
			}
		} catch {
			// Offline for a moment: the next beat tries again.
		}
	}

	async #stats() {
		const pc = this.#pc;
		if (!pc || pc.connectionState !== 'connected') return;
		try {
			const report = await pc.getStats();
			let rtt: number | null = null;
			let lost = 0;
			let got = 0;
			report.forEach((s) => {
				if (
					s.type === 'candidate-pair' &&
					s.nominated &&
					typeof s.currentRoundTripTime === 'number'
				)
					rtt = s.currentRoundTripTime;
				if (s.type === 'inbound-rtp' && s.kind === 'audio') {
					lost += s.packetsLost ?? 0;
					got += s.packetsReceived ?? 0;
				}
			});
			const dl = lost - this.#lost.lost;
			const dg = got - this.#lost.got;
			this.#lost = { lost, got };
			this.quality = qualityWord(rtt, dl + dg > 0 ? dl / (dl + dg) : null);
		} catch {
			// Stats are a nicety.
		}
	}
}

export const voice = new VoiceClient();

/** The mic test in voice settings: a level from 0 to 1 while it runs. Stops its own microphone. */
export async function startMicTest(
	deviceId: string,
	onLevel: (level: number) => void
): Promise<() => void> {
	const stream = await navigator.mediaDevices.getUserMedia({
		audio: { deviceId: deviceId ? { exact: deviceId } : undefined },
		video: false
	});
	const ctx = new AudioContext();
	const an = ctx.createAnalyser();
	an.fftSize = 512;
	ctx.createMediaStreamSource(stream).connect(an);
	const frame = new Uint8Array(512);
	const t = setInterval(() => {
		an.getByteTimeDomainData(frame);
		onLevel(Math.min(1, rms(frame) * 4));
	}, METER_MS);
	return () => {
		clearInterval(t);
		stream.getTracks().forEach((x) => x.stop());
		void ctx.close().catch(() => {});
	};
}
