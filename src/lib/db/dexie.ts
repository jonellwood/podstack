import Dexie, { type EntityTable } from 'dexie';
import type {
	AppSetting,
	Episode,
	EpisodeState,
	Podcast,
	QueueItem,
	Subscription
} from '$lib/types/domain';

export class PodstackDatabase extends Dexie {
	podcasts!: EntityTable<Podcast, 'id'>;
	episodes!: EntityTable<Episode, 'id'>;
	subscriptions!: EntityTable<Subscription, 'id'>;
	episodeStates!: EntityTable<EpisodeState, 'episodeId'>;
	queueItems!: EntityTable<QueueItem, 'id'>;
	settings!: EntityTable<AppSetting, 'key'>;

	constructor(name = 'podstack') {
		super(name);

		this.version(1).stores({
			podcasts: 'id, &feedUrl, title, updatedAt',
			episodes: 'id, podcastId, &[podcastId+identityKey], publishedAt, updatedAt',
			subscriptions: 'id, &podcastId, mode, status, updatedAt',
			episodeStates: 'episodeId, played, updatedAt',
			queueItems: 'id, &episodeId, position, lane, updatedAt',
			settings: 'key, updatedAt'
		});

		this.version(2)
			.stores({
				podcasts: 'id, &feedUrl, title, updatedAt',
				episodes: 'id, podcastId, &[podcastId+identityKey], publishedAt, updatedAt',
				subscriptions: 'id, &podcastId, mode, status, updatedAt',
				episodeStates: 'episodeId, played, updatedAt',
				queueItems: 'id, &episodeId, position, lane, updatedAt',
				settings: 'key, updatedAt'
			})
			.upgrade(async (transaction) => {
				const now = new Date().toISOString();
				await transaction
					.table('podcasts')
					.toCollection()
					.modify((podcast) => {
						podcast.resolvedFeedUrl ??= podcast.feedUrl;
						podcast.lastRefreshedAt ??= podcast.updatedAt ?? now;
					});
				await transaction
					.table('episodes')
					.toCollection()
					.modify((episode) => {
						episode.descriptionHtml ??= '';
					});
			});

		// IndexedDB keys do not support booleans, so played state is queried by collection filter.
		this.version(3).stores({
			podcasts: 'id, &feedUrl, title, updatedAt',
			episodes: 'id, podcastId, &[podcastId+identityKey], publishedAt, updatedAt',
			subscriptions: 'id, &podcastId, mode, status, updatedAt',
			episodeStates: 'episodeId, updatedAt',
			queueItems: 'id, &episodeId, position, lane, updatedAt',
			settings: 'key, updatedAt'
		});

		this.version(4)
			.stores({
				podcasts: 'id, &feedUrl, title, updatedAt',
				episodes: 'id, podcastId, &[podcastId+identityKey], publishedAt, updatedAt',
				subscriptions: 'id, &podcastId, mode, status, updatedAt',
				episodeStates: 'episodeId, updatedAt',
				queueItems: 'id, &episodeId, position, lane, updatedAt',
				settings: 'key, updatedAt'
			})
			.upgrade(async (transaction) => {
				await transaction
					.table('subscriptions')
					.toCollection()
					.modify((subscription) => {
						subscription.skipIntroSeconds ??= 0;
						subscription.skipOutroSeconds ??= 0;
					});
			});

		this.version(5)
			.stores({
				podcasts: 'id, &feedUrl, title, updatedAt',
				episodes: 'id, podcastId, &[podcastId+identityKey], publishedAt, updatedAt',
				subscriptions: 'id, &podcastId, mode, status, updatedAt',
				episodeStates: 'episodeId, updatedAt',
				queueItems: 'id, &episodeId, position, lane, updatedAt',
				settings: 'key, updatedAt'
			})
			.upgrade(async (transaction) => {
				await transaction
					.table('subscriptions')
					.toCollection()
					.modify((subscription) => {
						subscription.postCatchUpMode ??= 'ask';
						subscription.accumulationRule ??= 'manual';
						subscription.accumulationValue ??= 3;
					});
			});
	}
}

export const db = new PodstackDatabase();
