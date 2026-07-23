import { db } from '$lib/db/dexie';
import { mergeEpisodeProgress, newestByTimestamp } from '$lib/domain/sync/conflicts';
import type { Episode, EpisodeState, Podcast, QueueItem, Subscription } from '$lib/types/domain';
import { getAccountSession, getSupabaseClient } from './account.service';

export interface SyncSummary {
	subscriptions: number;
	episodeStates: number;
	queueItems: number;
	syncedAt: string;
}

type RemoteRow = Record<string, unknown>;

function requiredString(row: RemoteRow, key: string): string {
	const value = row[key];
	if (typeof value !== 'string') throw new Error(`Sync record is missing ${key}.`);
	return value;
}

function optionalString(row: RemoteRow, key: string): string | undefined {
	return typeof row[key] === 'string' ? row[key] : undefined;
}

function numberValue(row: RemoteRow, key: string, fallback = 0): number {
	const value = Number(row[key]);
	return Number.isFinite(value) ? value : fallback;
}

function podcastToRemote(podcast: Podcast) {
	return {
		id: podcast.id,
		feed_url: podcast.feedUrl,
		resolved_feed_url: podcast.resolvedFeedUrl,
		title: podcast.title,
		author: podcast.author,
		description: podcast.description,
		artwork_url: podcast.artworkUrl,
		website_url: podcast.websiteUrl,
		language: podcast.language,
		explicit: podcast.explicit,
		last_refreshed_at: podcast.lastRefreshedAt,
		created_at: podcast.createdAt,
		updated_at: podcast.updatedAt
	};
}

function remoteToPodcast(row: RemoteRow): Podcast {
	return {
		id: requiredString(row, 'id'),
		feedUrl: requiredString(row, 'feed_url'),
		resolvedFeedUrl: requiredString(row, 'resolved_feed_url'),
		title: requiredString(row, 'title'),
		author: requiredString(row, 'author'),
		description: requiredString(row, 'description'),
		artworkUrl: optionalString(row, 'artwork_url'),
		websiteUrl: optionalString(row, 'website_url'),
		language: optionalString(row, 'language'),
		explicit: typeof row.explicit === 'boolean' ? row.explicit : undefined,
		lastRefreshedAt: requiredString(row, 'last_refreshed_at'),
		createdAt: requiredString(row, 'created_at'),
		updatedAt: requiredString(row, 'updated_at')
	};
}

function episodeToRemote(episode: Episode) {
	return {
		id: episode.id,
		podcast_id: episode.podcastId,
		identity_key: episode.identityKey,
		guid: episode.guid,
		title: episode.title,
		description_html: episode.descriptionHtml,
		published_at: episode.publishedAt,
		duration_seconds: episode.durationSeconds,
		enclosure_url: episode.enclosureUrl,
		enclosure_type: episode.enclosureType,
		episode_type: episode.episodeType,
		season_number: episode.seasonNumber,
		episode_number: episode.episodeNumber,
		artwork_url: episode.artworkUrl,
		created_at: episode.createdAt,
		updated_at: episode.updatedAt
	};
}

function remoteToEpisode(row: RemoteRow): Episode {
	return {
		id: requiredString(row, 'id'),
		podcastId: requiredString(row, 'podcast_id'),
		identityKey: requiredString(row, 'identity_key'),
		guid: optionalString(row, 'guid'),
		title: requiredString(row, 'title'),
		descriptionHtml: requiredString(row, 'description_html'),
		publishedAt: requiredString(row, 'published_at'),
		durationSeconds:
			row.duration_seconds === null ? undefined : numberValue(row, 'duration_seconds'),
		enclosureUrl: requiredString(row, 'enclosure_url'),
		enclosureType: optionalString(row, 'enclosure_type'),
		episodeType: optionalString(row, 'episode_type') as Episode['episodeType'],
		seasonNumber: row.season_number === null ? undefined : numberValue(row, 'season_number'),
		episodeNumber: row.episode_number === null ? undefined : numberValue(row, 'episode_number'),
		artworkUrl: optionalString(row, 'artwork_url'),
		createdAt: requiredString(row, 'created_at'),
		updatedAt: requiredString(row, 'updated_at')
	};
}

function subscriptionToRemote(subscription: Subscription, userId: string) {
	return {
		id: subscription.id,
		user_id: userId,
		podcast_id: subscription.podcastId,
		mode: subscription.mode,
		status: subscription.status,
		start_episode_id: subscription.startEpisodeId,
		start_published_at: subscription.startPublishedAt,
		playback_speed: subscription.playbackSpeed,
		skip_intro_seconds: subscription.skipIntroSeconds,
		skip_outro_seconds: subscription.skipOutroSeconds,
		completion_percent: subscription.completionPercent,
		include_trailers: subscription.includeTrailers,
		include_bonus: subscription.includeBonus,
		post_catch_up_mode: subscription.postCatchUpMode,
		accumulation_rule: subscription.accumulationRule,
		accumulation_value: subscription.accumulationValue,
		caught_up_at: subscription.caughtUpAt,
		paused_at: subscription.pausedAt,
		created_at: subscription.createdAt,
		updated_at: subscription.updatedAt
	};
}

function remoteToSubscription(row: RemoteRow): Subscription {
	return {
		id: requiredString(row, 'id'),
		podcastId: requiredString(row, 'podcast_id'),
		mode: requiredString(row, 'mode') as Subscription['mode'],
		status: requiredString(row, 'status') as Subscription['status'],
		startEpisodeId: optionalString(row, 'start_episode_id'),
		startPublishedAt: optionalString(row, 'start_published_at'),
		playbackSpeed: numberValue(row, 'playback_speed', 1),
		skipIntroSeconds: numberValue(row, 'skip_intro_seconds'),
		skipOutroSeconds: numberValue(row, 'skip_outro_seconds'),
		completionPercent: numberValue(row, 'completion_percent', 0.9),
		includeTrailers: Boolean(row.include_trailers),
		includeBonus: Boolean(row.include_bonus),
		postCatchUpMode: requiredString(row, 'post_catch_up_mode') as Subscription['postCatchUpMode'],
		accumulationRule: requiredString(row, 'accumulation_rule') as Subscription['accumulationRule'],
		accumulationValue: numberValue(row, 'accumulation_value', 3),
		caughtUpAt: optionalString(row, 'caught_up_at'),
		pausedAt: optionalString(row, 'paused_at'),
		createdAt: requiredString(row, 'created_at'),
		updatedAt: requiredString(row, 'updated_at')
	};
}

function episodeStateToRemote(state: EpisodeState, userId: string) {
	return {
		user_id: userId,
		episode_id: state.episodeId,
		progress_seconds: state.progressSeconds,
		duration_seconds_observed: state.durationSecondsObserved,
		played: state.played,
		completed_at: state.completedAt,
		excluded: state.excluded,
		starred: state.starred,
		downloaded: state.downloaded,
		last_played_at: state.lastPlayedAt,
		updated_at: state.updatedAt
	};
}

function remoteToEpisodeState(row: RemoteRow): EpisodeState {
	return {
		episodeId: requiredString(row, 'episode_id'),
		progressSeconds: numberValue(row, 'progress_seconds'),
		durationSecondsObserved:
			row.duration_seconds_observed === null
				? undefined
				: numberValue(row, 'duration_seconds_observed'),
		played: Boolean(row.played),
		completedAt: optionalString(row, 'completed_at'),
		excluded: Boolean(row.excluded),
		starred: typeof row.starred === 'boolean' ? row.starred : undefined,
		downloaded: typeof row.downloaded === 'boolean' ? row.downloaded : undefined,
		lastPlayedAt: optionalString(row, 'last_played_at'),
		updatedAt: requiredString(row, 'updated_at')
	};
}

function queueItemToRemote(item: QueueItem, userId: string) {
	return {
		id: item.id,
		user_id: userId,
		episode_id: item.episodeId,
		position: item.position,
		lane: item.lane,
		source: item.source,
		locked: item.locked,
		created_at: item.createdAt,
		updated_at: item.updatedAt
	};
}

function remoteToQueueItem(row: RemoteRow): QueueItem {
	return {
		id: requiredString(row, 'id'),
		episodeId: requiredString(row, 'episode_id'),
		position: numberValue(row, 'position'),
		lane: requiredString(row, 'lane') as QueueItem['lane'],
		source: requiredString(row, 'source') as QueueItem['source'],
		locked: Boolean(row.locked),
		createdAt: requiredString(row, 'created_at'),
		updatedAt: requiredString(row, 'updated_at')
	};
}

async function deviceId(userId: string): Promise<string> {
	const settingKey = `sync.deviceId.${userId}`;
	const existing = await db.settings.get(settingKey);
	if (typeof existing?.value === 'string') return existing.value;
	const id = crypto.randomUUID();
	await db.settings.put({
		key: settingKey,
		value: id,
		updatedAt: new Date().toISOString()
	});
	const supabase = getSupabaseClient()!;
	const { error } = await supabase.from('devices').upsert({
		id,
		user_id: userId,
		device_name: navigator.userAgent.includes('Mobile') ? 'Mobile tape deck' : 'Web tape deck',
		platform: navigator.platform || 'Web',
		last_seen_at: new Date().toISOString()
	});
	if (error) throw error;
	return id;
}

async function ingestLocalMetadata(): Promise<void> {
	const supabase = getSupabaseClient()!;
	const subscriptions = await db.subscriptions.toArray();
	for (const subscription of subscriptions) {
		const podcast = await db.podcasts.get(subscription.podcastId);
		if (!podcast) continue;
		const episodes = await db.episodes.where('podcastId').equals(subscription.podcastId).toArray();
		const { error } = await supabase.rpc('ingest_podcast_metadata', {
			podcast_payload: podcastToRemote(podcast),
			episode_payload: episodes.map(episodeToRemote)
		});
		if (error) throw error;
	}
}

export async function syncNow(): Promise<SyncSummary> {
	const supabase = getSupabaseClient();
	const session = await getAccountSession();
	if (!supabase || !session) throw new Error('Sign in before syncing this deck.');
	const userId = session.user.id;
	const currentDeviceId = await deviceId(userId);
	await ingestLocalMetadata();

	const [remoteSubscriptionResult, remoteStateResult, remoteQueueResult] = await Promise.all([
		supabase.from('subscriptions').select('*'),
		supabase.from('episode_state').select('*'),
		supabase.from('queue_items').select('*')
	]);
	for (const result of [remoteSubscriptionResult, remoteStateResult, remoteQueueResult]) {
		if (result.error) throw result.error;
	}

	const localSubscriptions = await db.subscriptions.toArray();
	const subscriptionMap = new Map(localSubscriptions.map((item) => [item.podcastId, item]));
	const replacedSubscriptionIds: string[] = [];
	for (const row of remoteSubscriptionResult.data as RemoteRow[]) {
		const remote = remoteToSubscription(row);
		const local = subscriptionMap.get(remote.podcastId);
		if (local && local.id !== remote.id) replacedSubscriptionIds.push(local.id);
		const merged = local ? newestByTimestamp(local, remote) : remote;
		subscriptionMap.set(remote.podcastId, { ...merged, id: remote.id });
	}
	const subscriptions = [...subscriptionMap.values()];

	const podcastIds = [...new Set(subscriptions.map((item) => item.podcastId))];
	if (podcastIds.length > 0) {
		const [podcastsResult, episodesResult] = await Promise.all([
			supabase.from('podcasts').select('*').in('id', podcastIds),
			supabase.from('episodes').select('*').in('podcast_id', podcastIds)
		]);
		if (podcastsResult.error) throw podcastsResult.error;
		if (episodesResult.error) throw episodesResult.error;
		await db.transaction('rw', db.podcasts, db.episodes, async () => {
			await db.podcasts.bulkPut((podcastsResult.data as RemoteRow[]).map(remoteToPodcast));
			await db.episodes.bulkPut((episodesResult.data as RemoteRow[]).map(remoteToEpisode));
		});
	}
	await db.transaction('rw', db.subscriptions, async () => {
		if (replacedSubscriptionIds.length > 0) {
			await db.subscriptions.bulkDelete(replacedSubscriptionIds);
		}
		await db.subscriptions.bulkPut(subscriptions);
	});
	const subscriptionUpsert = await supabase
		.from('subscriptions')
		.upsert(subscriptions.map((item) => subscriptionToRemote(item, userId)));
	if (subscriptionUpsert.error) throw subscriptionUpsert.error;

	const localStates = await db.episodeStates.toArray();
	const stateMap = new Map(localStates.map((item) => [item.episodeId, item]));
	for (const row of remoteStateResult.data as RemoteRow[]) {
		const remote = remoteToEpisodeState(row);
		const local = stateMap.get(remote.episodeId);
		stateMap.set(remote.episodeId, local ? mergeEpisodeProgress(local, remote) : remote);
	}
	const states = [...stateMap.values()];
	await db.episodeStates.bulkPut(states);
	if (states.length > 0) {
		const stateUpsert = await supabase
			.from('episode_state')
			.upsert(states.map((item) => episodeStateToRemote(item, userId)));
		if (stateUpsert.error) throw stateUpsert.error;
	}

	const localQueue = await db.queueItems.toArray();
	const queueMap = new Map(localQueue.map((item) => [item.episodeId, item]));
	const replacedQueueIds: string[] = [];
	for (const row of remoteQueueResult.data as RemoteRow[]) {
		const remote = remoteToQueueItem(row);
		const local = queueMap.get(remote.episodeId);
		if (local && local.id !== remote.id) replacedQueueIds.push(local.id);
		const merged = local ? newestByTimestamp(local, remote) : remote;
		queueMap.set(remote.episodeId, { ...merged, id: remote.id });
	}
	const queueItems = [...queueMap.values()];
	await db.transaction('rw', db.queueItems, async () => {
		if (replacedQueueIds.length > 0) await db.queueItems.bulkDelete(replacedQueueIds);
		await db.queueItems.bulkPut(queueItems);
	});
	if (queueItems.length > 0) {
		const queueUpsert = await supabase
			.from('queue_items')
			.upsert(queueItems.map((item) => queueItemToRemote(item, userId)));
		if (queueUpsert.error) throw queueUpsert.error;
	}

	const syncedAt = new Date().toISOString();
	await Promise.all([
		db.settings.put({ key: 'sync.lastAt', value: syncedAt, updatedAt: syncedAt }),
		supabase
			.from('devices')
			.update({ last_seen_at: syncedAt })
			.eq('id', currentDeviceId)
			.eq('user_id', userId)
	]);
	return {
		subscriptions: subscriptions.length,
		episodeStates: states.length,
		queueItems: queueItems.length,
		syncedAt
	};
}
