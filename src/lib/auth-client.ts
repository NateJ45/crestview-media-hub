// Browser side of Better Auth: only the passkey calls need JavaScript. The email link
// works through a plain form post, so it also works without scripts.
import { createAuthClient } from 'better-auth/client';
import { passkeyClient } from '@better-auth/passkey/client';

export const authClient = createAuthClient({ plugins: [passkeyClient()] });

/** True when this browser can use face, fingerprint or a phone screen lock to sign in. */
export async function passkeysWork(): Promise<boolean> {
	if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;
	try {
		return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
	} catch {
		return false;
	}
}
