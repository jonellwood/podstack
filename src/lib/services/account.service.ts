import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/public';

let client: SupabaseClient | undefined;

export function isAccountSyncConfigured(): boolean {
	return Boolean(env.PUBLIC_SUPABASE_URL && env.PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function getSupabaseClient(): SupabaseClient | undefined {
	const url = env.PUBLIC_SUPABASE_URL;
	const publishableKey = env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
	if (!url || !publishableKey) return undefined;
	client ??= createClient(url, publishableKey, {
		auth: {
			persistSession: true,
			autoRefreshToken: true,
			detectSessionInUrl: true
		}
	});
	return client;
}

export async function getAccountSession(): Promise<Session | null> {
	const supabase = getSupabaseClient();
	if (!supabase) return null;
	const { data, error } = await supabase.auth.getSession();
	if (error) throw error;
	return data.session;
}

export async function sendSignInLink(email: string): Promise<void> {
	const supabase = getSupabaseClient();
	if (!supabase) throw new Error('Account sync is not configured on this deployment.');
	const { error } = await supabase.auth.signInWithOtp({
		email,
		options: { emailRedirectTo: `${window.location.origin}/settings` }
	});
	if (error) throw error;
}

export async function verifySignInCode(email: string, token: string): Promise<Session> {
	const supabase = getSupabaseClient();
	if (!supabase) throw new Error('Account sync is not configured on this deployment.');
	const { data, error } = await supabase.auth.verifyOtp({
		email,
		token: token.replace(/\s/g, ''),
		type: 'email'
	});
	if (error) throw error;
	if (!data.session) throw new Error('The sign-in code could not create a session.');
	return data.session;
}

export async function signOutAccount(): Promise<void> {
	const supabase = getSupabaseClient();
	if (!supabase) return;
	const { error } = await supabase.auth.signOut();
	if (error) throw error;
}
