<script lang="ts">
	import { onMount } from 'svelte';
	import type { Session } from '@supabase/supabase-js';
	import { db } from '$lib/db/dexie';
	import { createOpml, parseOpml, type OpmlSubscription } from '$lib/domain/feeds/opml';
	import {
		getAccountSession,
		getSupabaseClient,
		isAccountSyncConfigured,
		sendSignInLink,
		signOutAccount,
		verifySignInCode
	} from '$lib/services/account.service';
	import { loadFeed } from '$lib/services/feed.service';
	import { saveSubscription } from '$lib/services/library.service';
	import { syncNow } from '$lib/services/sync.service';

	let importing = $state(false);
	let transferMessage = $state('');
	let accountEmail = $state('');
	let accountCode = $state('');
	let accountMessage = $state('');
	let accountBusy = $state(false);
	let awaitingCode = $state(false);
	let accountSession = $state<Session | null>(null);
	let syncConfigured = $state(false);
	let syncing = $state(false);
	let lastSyncedAt = $state<string | undefined>();
	let diagnostics = $state({
		subscriptions: 0,
		episodes: 0,
		played: 0,
		queueItems: 0,
		storage: 'Checking…',
		online: true
	});

	async function loadDiagnostics() {
		const [subscriptions, episodes, played, queueItems] = await Promise.all([
			db.subscriptions.count(),
			db.episodes.count(),
			db.episodeStates.filter((state) => state.played).count(),
			db.queueItems.count()
		]);
		let storage = 'Unavailable';
		if (navigator.storage?.estimate) {
			const estimate = await navigator.storage.estimate();
			const usedMb = (estimate.usage ?? 0) / 1024 / 1024;
			const quotaMb = (estimate.quota ?? 0) / 1024 / 1024;
			storage = `${usedMb.toFixed(1)} MB of ${quotaMb.toFixed(0)} MB`;
		}
		diagnostics = {
			subscriptions,
			episodes,
			played,
			queueItems,
			storage,
			online: navigator.onLine
		};
	}

	onMount(() => {
		void loadDiagnostics();
		void db.settings.get('sync.lastAt').then((setting) => {
			if (typeof setting?.value === 'string') lastSyncedAt = setting.value;
		});
		syncConfigured = isAccountSyncConfigured();
		if (!syncConfigured) return;
		void getAccountSession()
			.then((session) => (accountSession = session))
			.catch((error) => {
				accountMessage = error instanceof Error ? error.message : 'Account session failed.';
			});
		const supabase = getSupabaseClient();
		const {
			data: { subscription }
		} = supabase!.auth.onAuthStateChange((_event, session) => {
			accountSession = session;
		});
		return () => subscription.unsubscribe();
	});

	async function requestSignIn() {
		if (!accountEmail) return;
		accountBusy = true;
		accountMessage = '';
		try {
			await sendSignInLink(accountEmail);
			awaitingCode = true;
			accountMessage = 'Code sent. Enter the eight digits from your email.';
		} catch (error) {
			awaitingCode = true;
			accountMessage =
				error instanceof Error
					? `${error.message} If you already have a code, enter it below.`
					: 'The code could not be sent. If you already have one, enter it below.';
		} finally {
			accountBusy = false;
		}
	}

	async function verifyCode() {
		if (!accountEmail || accountCode.replace(/\s/g, '').length !== 8) return;
		accountBusy = true;
		accountMessage = '';
		try {
			accountSession = await verifySignInCode(accountEmail, accountCode);
			accountCode = '';
			awaitingCode = false;
			accountMessage = 'Deck connected. Syncing this stack…';
			try {
				const summary = await syncNow();
				lastSyncedAt = summary.syncedAt;
				accountMessage = `Deck connected · synced ${summary.subscriptions} show(s), ${summary.episodeStates} episode state(s), and ${summary.queueItems} queue item(s).`;
				await loadDiagnostics();
			} catch (syncError) {
				accountMessage = `Deck connected, but the first sync failed: ${
					syncError instanceof Error ? syncError.message : 'Unknown sync error.'
				}`;
			}
		} catch (error) {
			accountMessage =
				error instanceof Error ? error.message : 'The sign-in code could not be verified.';
		} finally {
			accountBusy = false;
		}
	}

	async function signOut() {
		accountBusy = true;
		accountMessage = '';
		try {
			await signOutAccount();
			accountMessage = 'Signed out. Your local stack is still right here.';
		} catch (error) {
			accountMessage = error instanceof Error ? error.message : 'Sign out failed.';
		} finally {
			accountBusy = false;
		}
	}

	async function synchronize() {
		syncing = true;
		accountMessage = 'Lining up both tape decks…';
		try {
			const summary = await syncNow();
			lastSyncedAt = summary.syncedAt;
			accountMessage = `Synced ${summary.subscriptions} show(s), ${summary.episodeStates} episode state(s), and ${summary.queueItems} queue item(s).`;
			await loadDiagnostics();
		} catch (error) {
			accountMessage = error instanceof Error ? error.message : 'Sync failed.';
		} finally {
			syncing = false;
		}
	}

	async function exportOpml() {
		const subscriptions = await db.subscriptions.toArray();
		const outlines: OpmlSubscription[] = [];
		for (const subscription of subscriptions) {
			const podcast = await db.podcasts.get(subscription.podcastId);
			if (!podcast) continue;
			outlines.push({
				title: podcast.title,
				feedUrl: podcast.feedUrl,
				websiteUrl: podcast.websiteUrl
			});
		}

		const blob = new Blob([createOpml(outlines)], { type: 'text/x-opml;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = `podstack-subscriptions-${new Date().toISOString().slice(0, 10)}.opml`;
		anchor.click();
		URL.revokeObjectURL(url);
		transferMessage = `Exported ${outlines.length} subscription(s).`;
	}

	async function importOpml(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		importing = true;
		transferMessage = 'Reading the stack…';

		try {
			const outlines = parseOpml(await file.text());
			let imported = 0;
			let skipped = 0;
			let failed = 0;

			for (const [index, outline] of outlines.entries()) {
				transferMessage = `Checking ${index + 1} of ${outlines.length}: ${outline.title}`;
				try {
					const existingPodcast =
						(await db.podcasts.where('feedUrl').equals(outline.feedUrl).first()) ??
						(await db.podcasts
							.filter((podcast) => podcast.resolvedFeedUrl === outline.feedUrl)
							.first());
					if (
						existingPodcast &&
						(await db.subscriptions.where('podcastId').equals(existingPodcast.id).count())
					) {
						skipped += 1;
						continue;
					}
					const feed = await loadFeed(outline.feedUrl);
					await saveSubscription(feed, feed.episodes[0].id);
					imported += 1;
				} catch {
					failed += 1;
				}
			}
			transferMessage = `Imported ${imported}; skipped ${skipped} already subscribed; ${failed} failed.`;
			await loadDiagnostics();
		} catch (error) {
			transferMessage = error instanceof Error ? error.message : 'The OPML file could not be read.';
		} finally {
			importing = false;
			input.value = '';
		}
	}
</script>

<svelte:head><title>Settings · Podstack</title></svelte:head>

<div class="page-heading compact">
	<div>
		<p class="kicker">Make it yours</p>
		<h1>Settings</h1>
		<p class="lede">Defaults apply to new subscriptions. Each show can override them.</p>
	</div>
</div>

<div class="settings-grid">
	<section class="settings-panel">
		<div class="section-heading">
			<div>
				<p class="eyebrow">Listening</p>
				<h2>Playback defaults</h2>
			</div>
		</div>
		<label class="setting-row">
			<span><strong>Playback speed</strong><small>Default for newly added shows</small></span>
			<select aria-label="Default playback speed">
				<option>1×</option>
				<option>1.25×</option>
				<option>1.5×</option>
				<option>2×</option>
			</select>
		</label>
		<label class="setting-row">
			<span><strong>Completion threshold</strong><small>Mark an episode played at</small></span>
			<select aria-label="Completion threshold">
				<option>90%</option>
				<option>95%</option>
				<option>100%</option>
			</select>
		</label>
		<label class="setting-row">
			<span><strong>Skip forward</strong><small>Player button interval</small></span>
			<select aria-label="Skip forward interval">
				<option>30 seconds</option>
				<option>45 seconds</option>
				<option>60 seconds</option>
			</select>
		</label>
	</section>

	<section class="settings-panel">
		<div class="section-heading">
			<div>
				<p class="eyebrow">Your data</p>
				<h2>Local & portable</h2>
			</div>
			<span class="local-badge">On this device</span>
		</div>
		<div class="setting-row">
			<span><strong>OPML subscriptions</strong><small>Move your shows in or out</small></span>
			<div class="button-pair">
				<label class="file-button">
					<input type="file" accept=".opml,.xml,text/x-opml,text/xml" onchange={importOpml} />
					{importing ? 'Importing…' : 'Import'}
				</label>
				<button onclick={exportOpml}>Export</button>
			</div>
		</div>
		{#if transferMessage}
			<p class="transfer-message" aria-live="polite">{transferMessage}</p>
		{/if}
		<div class="account-sync">
			<div>
				<p class="eyebrow">Account sync</p>
				<h3>{accountSession ? 'Deck connected' : 'Carry your stack between devices'}</h3>
				<p>
					{accountSession
						? `Signed in as ${accountSession.user.email ?? 'a Podstack listener'}.`
						: 'Optional magic-link sign in. Local listening remains available without an account.'}
				</p>
			</div>
			{#if accountSession}
				<div class="sync-actions">
					<button class="sync-now" onclick={synchronize} disabled={syncing}>
						{syncing ? 'Syncing…' : 'Sync now'}
					</button>
					<button onclick={signOut} disabled={accountBusy}>
						{accountBusy ? 'Signing out…' : 'Sign out'}
					</button>
				</div>
			{:else if syncConfigured}
				{#if awaitingCode}
					<form
						class="otp-form"
						onsubmit={(event) => {
							event.preventDefault();
							void verifyCode();
						}}
					>
						<label for="account-code">Eight-digit sign-in code</label>
						<div>
							<input
								id="account-code"
								class="otp-input"
								type="text"
								inputmode="numeric"
								autocomplete="one-time-code"
								pattern={'[0-9 ]{8,}'}
								maxlength="11"
								bind:value={accountCode}
								placeholder="00000000"
								required
							/>
							<button disabled={accountBusy || accountCode.replace(/\s/g, '').length !== 8}>
								{accountBusy ? 'Checking…' : 'Connect deck'}
							</button>
						</div>
						<button
							class="resend-code"
							type="button"
							disabled={accountBusy}
							onclick={requestSignIn}
						>
							Send another code
						</button>
						<button
							class="resend-code"
							type="button"
							disabled={accountBusy}
							onclick={() => {
								awaitingCode = false;
								accountCode = '';
								accountMessage = '';
							}}
						>
							Use a different email
						</button>
					</form>
				{:else}
					<form
						onsubmit={(event) => {
							event.preventDefault();
							void requestSignIn();
						}}
					>
						<label for="account-email">Email address</label>
						<div>
							<input
								id="account-email"
								type="email"
								bind:value={accountEmail}
								placeholder="you@example.com"
								required
								autocomplete="email"
							/>
							<button disabled={accountBusy}>
								{accountBusy ? 'Sending…' : 'Email a sign-in code'}
							</button>
						</div>
						<button
							class="resend-code"
							type="button"
							onclick={() => {
								if (!accountEmail) {
									accountMessage = 'Enter the email address that received the code first.';
									return;
								}
								awaitingCode = true;
								accountMessage = 'Enter the eight-digit code you already received.';
							}}
						>
							I already have a code
						</button>
					</form>
				{/if}
			{:else}
				<p class="sync-unavailable">Add Supabase environment variables to enable sign-in.</p>
			{/if}
			{#if accountMessage}<p class="account-message" aria-live="polite">{accountMessage}</p>{/if}
			{#if accountSession}
				<p class="sync-foundation-note">
					{lastSyncedAt
						? `Last synced ${new Date(lastSyncedAt).toLocaleString()}.`
						: 'This deck has not synced yet.'}
				</p>
			{/if}
		</div>
	</section>
</div>

<section class="diagnostics-panel" aria-labelledby="diagnostics-title">
	<div class="section-heading">
		<div>
			<p class="eyebrow">Deck check</p>
			<h2 id="diagnostics-title">Local diagnostics</h2>
		</div>
		<button onclick={loadDiagnostics}>Refresh counts</button>
	</div>
	<dl>
		<div>
			<dt>Subscriptions</dt>
			<dd>{diagnostics.subscriptions}</dd>
		</div>
		<div>
			<dt>Cached episodes</dt>
			<dd>{diagnostics.episodes}</dd>
		</div>
		<div>
			<dt>Played episodes</dt>
			<dd>{diagnostics.played}</dd>
		</div>
		<div>
			<dt>Queued items</dt>
			<dd>{diagnostics.queueItems}</dd>
		</div>
		<div>
			<dt>Browser storage</dt>
			<dd>{diagnostics.storage}</dd>
		</div>
		<div>
			<dt>Feed access</dt>
			<dd>{diagnostics.online ? 'Online · on track' : 'Offline · local only'}</dd>
		</div>
	</dl>
	<p>Counts only. Podstack does not send your listening history to analytics.</p>
</section>
