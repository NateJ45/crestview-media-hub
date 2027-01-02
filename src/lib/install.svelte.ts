// This device, live: the browser's install offer (kept by the small script in app.html),
// whether the hub was opened from the home screen, and this browser's push subscription.
// Browser only; every function is safe to call where a feature is missing.
import {
	installBy,
	installState,
	platformOf,
	pushSupport,
	type InstallBy,
	type Platform
} from './install.js';

interface InstallPromptEvent extends Event {
	prompt(): Promise<unknown>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
	interface Window {
		cvInstallPrompt?: InstallPromptEvent | null;
	}
}

class Device {
	/** False until read in the browser, so the server and first paint show nothing device-bound. */
	ready = $state(false);
	platform = $state<Platform>('other');
	/** Whose install words fit this device (install.ts `installBy`). */
	by = $state<InstallBy>('computer');
	standalone = $state(false);
	hasPrompt = $state(false);
	apis = $state(false);
	permission = $state<NotificationPermission | null>(null);
	private started = false;

	start(): void {
		if (this.started || typeof window === 'undefined') return;
		this.started = true;
		const mode = window.matchMedia('(display-mode: standalone)');
		const read = () => {
			this.standalone = mode.matches || (navigator as { standalone?: boolean }).standalone === true;
			this.hasPrompt = !!window.cvInstallPrompt;
			this.permission = 'Notification' in window ? Notification.permission : null;
		};
		this.platform = platformOf(navigator.userAgent, navigator.maxTouchPoints);
		this.by = installBy(
			navigator.userAgent,
			window.matchMedia('(hover: none) and (pointer: coarse)').matches
		);
		this.apis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
		read();
		window.addEventListener('cv-install', read);
		window.addEventListener('appinstalled', () => {
			window.cvInstallPrompt = null;
			this.standalone = true;
			this.hasPrompt = false;
		});
		mode.addEventListener?.('change', read);
		this.ready = true;
	}

	get install() {
		return installState(this);
	}

	get support() {
		return pushSupport(this);
	}

	/** The browser's own install dialog. True when the person accepted. */
	async promptInstall(): Promise<boolean> {
		const offer = window.cvInstallPrompt;
		if (!offer) return false;
		await offer.prompt();
		const choice = await offer.userChoice;
		// An offer can be used once.
		window.cvInstallPrompt = null;
		this.hasPrompt = false;
		return choice.outcome === 'accepted';
	}
}

export const device = new Device();

/** The hub's id for an endpoint (SHA-256 hex), so the endpoint itself stays in the browser. */
async function idFor(endpoint: string): Promise<string> {
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
	return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The service worker, or null when there is none to be had within a few seconds. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
	if (!('serviceWorker' in navigator)) return null;
	return Promise.race([
		navigator.serviceWorker.ready,
		new Promise<null>((done) => setTimeout(() => done(null), 4000))
	]);
}

/** The id of this browser's subscription, '' when it has none. */
export async function thisDeviceId(): Promise<string> {
	const sub = await (await registration())?.pushManager?.getSubscription();
	return sub ? idFor(sub.endpoint) : '';
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
	const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
	const out = new Uint8Array(s.length);
	for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
	return out;
}

const send = (method: 'POST' | 'DELETE', body: unknown) =>
	fetch('/push/subscribe', {
		method,
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});

/** Ask permission (only ever from a tap), subscribe and tell the hub. Throws plain words. */
export async function turnPushOn(publicKey: string): Promise<string> {
	const permission = await Notification.requestPermission();
	device.permission = permission;
	if (permission !== 'granted')
		throw new Error('Notifications were not allowed. You can change that in the browser settings.');
	const reg = await registration();
	if (!reg) throw new Error('This browser is not ready yet. Reload and try again.');
	let sub: PushSubscription;
	try {
		const old = await reg.pushManager.getSubscription();
		// A subscription made with an older key cannot be reused.
		if (old) await old.unsubscribe();
		sub = await reg.pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: keyBytes(publicKey)
		});
	} catch {
		throw new Error('This browser could not reach its notification service. Try again later.');
	}
	const res = await send('POST', sub.toJSON());
	if (!res.ok) {
		await sub.unsubscribe().catch(() => {});
		const words = ((await res.json().catch(() => null)) as { message?: string } | null)?.message;
		throw new Error(words ?? 'That did not save. Try again.');
	}
	return ((await res.json()) as { id: string }).id;
}

export async function turnPushOff(id: string): Promise<void> {
	const sub = await (await registration())?.pushManager?.getSubscription();
	await sub?.unsubscribe().catch(() => {});
	const res = await send('DELETE', { id });
	if (!res.ok) throw new Error('That did not save. Try again.');
}
