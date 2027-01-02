// Which way this device can put the hub on its home screen, and whether it can be sent
// notifications. Pure, no bindings. docs/REFERENCE.md "Install and push".

export type Platform = 'ios' | 'android' | 'other';

/** iPadOS says it is a Mac: a Mac with a touch screen is an iPad. */
export function platformOf(userAgent: string, maxTouchPoints = 0): Platform {
	if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios';
	if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'ios';
	return /Android/.test(userAgent) ? 'android' : 'other';
}

/**
 * installed: opened from the home screen. prompt: the browser offers its own install dialog
 * (Chrome and Edge, on Android and computers). ios: Share, then Add to Home Screen (there is
 * no dialog). manual: the browser's menu.
 */
export type InstallState = 'installed' | 'prompt' | 'ios' | 'manual';

export function installState(s: {
	standalone: boolean;
	hasPrompt: boolean;
	platform: Platform;
}): InstallState {
	if (s.standalone) return 'installed';
	if (s.hasPrompt) return 'prompt';
	return s.platform === 'ios' ? 'ios' : 'manual';
}

/**
 * Whose words to use where the browser has no install button of its own: a phone or tablet we do not
 * know by name, Safari on a Mac (File, Add to Dock), or any other browser on a computer.
 */
export type InstallBy = 'phone' | 'mac-safari' | 'computer';

export function installBy(userAgent: string, touchOnly = false): InstallBy {
	if (touchOnly || /Android|Mobile|Tablet/i.test(userAgent)) return 'phone';
	return /Macintosh/.test(userAgent) && /Version\/\S+ Safari\//.test(userAgent)
		? 'mac-safari'
		: 'computer';
}

/**
 * ok: may ask. needs-install: an iPhone or iPad in the browser (notifications work only from
 * the home screen, iOS 16.4 and later). blocked: the person said no to the browser.
 */
export type PushSupport = 'ok' | 'needs-install' | 'unsupported' | 'blocked';

export function pushSupport(s: {
	platform: Platform;
	standalone: boolean;
	/** The browser has service workers, PushManager and Notification. */
	apis: boolean;
	permission: NotificationPermission | null;
}): PushSupport {
	if (s.platform === 'ios' && !s.standalone) return 'needs-install';
	if (!s.apis) return 'unsupported';
	return s.permission === 'denied' ? 'blocked' : 'ok';
}
