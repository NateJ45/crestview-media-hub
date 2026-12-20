// The one recording that is playing (DESIGN.md "Music player"): started from a row on a service,
// it keeps going while the person reads a chart or opens another page of the hub. One at a time,
// never on its own, and only from the hub's private address (src/routes/music-file).
import { musicHref } from '#lib/music.js';

export interface Track {
	id: string;
	/** The song, or the service when it belongs to no song. */
	title: string;
	/** "Recording, Alto, key of D". */
	words: string;
}

export const SPEEDS = [1, 0.75, 0.5] as const;
export const speedWords = (r: number) =>
	r === 1 ? 'Normal speed' : `${Math.round(r * 100)}% speed`;
export const clock = (s: number) =>
	`${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

class MusicPlayer {
	current = $state.raw<Track | null>(null);
	playing = $state(false);
	at = $state(0);
	length = $state(0);
	rate = $state<number>(1);
	problem = $state('');
	/** How many rows with the player's controls are on screen: while one is, the bar is not needed. */
	inView = $state(0);
	private audio: HTMLAudioElement | null = null;

	private make(): HTMLAudioElement {
		const a = new Audio();
		a.preload = 'metadata';
		a.addEventListener('play', () => (this.playing = true));
		a.addEventListener('pause', () => (this.playing = false));
		a.addEventListener('ended', () => {
			this.playing = false;
			a.currentTime = 0;
		});
		a.addEventListener('timeupdate', () => (this.at = a.currentTime));
		const length = () => {
			if (Number.isFinite(a.duration)) this.length = a.duration;
		};
		a.addEventListener('loadedmetadata', length);
		a.addEventListener('durationchange', length);
		a.addEventListener('error', () => {
			if (this.current) this.fail();
		});
		return a;
	}
	private fail() {
		this.playing = false;
		this.problem = 'That did not play. Try again, or download it.';
	}

	toggle(track: Track) {
		const a = (this.audio ??= this.make());
		if (this.current?.id !== track.id) {
			this.current = track;
			this.at = 0;
			this.length = 0;
			a.src = musicHref(track.id);
			this.tellDevice(track);
		} else if (!a.paused) {
			a.pause();
			return;
		}
		if (this.problem) a.load();
		this.problem = '';
		a.defaultPlaybackRate = this.rate;
		a.playbackRate = this.rate;
		a.play().catch((e: unknown) => {
			// Another recording was started before this one was ready: not a problem.
			if ((e as Error).name !== 'AbortError') this.fail();
		});
	}
	/** The bar's own play button. */
	again() {
		if (this.current) this.toggle(this.current);
	}
	seek(to: number) {
		if (!this.audio) return;
		this.audio.currentTime = Math.max(0, Math.min(this.length || to, to));
		this.at = this.audio.currentTime;
	}
	back = () => this.seek((this.audio?.currentTime ?? 0) - 10);
	nextSpeed() {
		const n = SPEEDS.findIndex((s) => s === this.rate);
		this.rate = SPEEDS[(n + 1) % SPEEDS.length];
		if (this.audio) this.audio.playbackRate = this.rate;
	}
	close() {
		const a = this.audio;
		this.current = null;
		this.playing = false;
		this.problem = '';
		if (a) {
			a.pause();
			a.removeAttribute('src');
			a.load();
		}
		if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
	}

	/** The phone's lock screen and headphone buttons. */
	private tellDevice(t: Track) {
		if (!('mediaSession' in navigator)) return;
		navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.words });
		const on = (name: MediaSessionAction, fn: () => void) => {
			try {
				navigator.mediaSession.setActionHandler(name, fn);
			} catch {
				// An older browser without this button.
			}
		};
		on('play', () => void this.audio?.play());
		on('pause', () => this.audio?.pause());
		on('seekbackward', this.back);
	}
}

export const player = new MusicPlayer();
