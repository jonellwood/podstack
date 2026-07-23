export type SubscriptionMode = 'binge' | 'current';
export type SubscriptionStatus = 'active' | 'accumulating' | 'caught-up' | 'archived';
export type PostCatchUpMode = 'ask' | 'continue' | 'accumulate';
export type AccumulationRule = 'manual' | 'count' | 'days';
export type QueueLane = 'binge' | 'current' | 'manual';
export type QueueSource = 'binge-refill' | 'current-policy' | 'manual';

export interface Podcast {
	id: string;
	feedUrl: string;
	resolvedFeedUrl: string;
	title: string;
	author: string;
	description: string;
	artworkUrl?: string;
	websiteUrl?: string;
	language?: string;
	explicit?: boolean;
	lastRefreshedAt: string;
	createdAt: string;
	updatedAt: string;
}

export interface Episode {
	id: string;
	podcastId: string;
	identityKey: string;
	guid?: string;
	title: string;
	descriptionHtml: string;
	publishedAt: string;
	durationSeconds?: number;
	enclosureUrl: string;
	enclosureType?: string;
	episodeType?: 'full' | 'trailer' | 'bonus';
	seasonNumber?: number;
	episodeNumber?: number;
	artworkUrl?: string;
	createdAt: string;
	updatedAt: string;
}

export interface Subscription {
	id: string;
	podcastId: string;
	mode: SubscriptionMode;
	status: SubscriptionStatus;
	startEpisodeId?: string;
	startPublishedAt?: string;
	playbackSpeed: number;
	skipIntroSeconds: number;
	skipOutroSeconds: number;
	completionPercent: number;
	includeTrailers: boolean;
	includeBonus: boolean;
	postCatchUpMode: PostCatchUpMode;
	accumulationRule: AccumulationRule;
	accumulationValue: number;
	caughtUpAt?: string;
	pausedAt?: string;
	createdAt: string;
	updatedAt: string;
}

export interface EpisodeState {
	episodeId: string;
	progressSeconds: number;
	durationSecondsObserved?: number;
	played: boolean;
	completedAt?: string;
	excluded: boolean;
	starred?: boolean;
	downloaded?: boolean;
	lastPlayedAt?: string;
	updatedAt: string;
}

export interface QueueItem {
	id: string;
	episodeId: string;
	position: number;
	lane: QueueLane;
	source: QueueSource;
	locked: boolean;
	createdAt: string;
	updatedAt: string;
}

export interface AppSetting {
	key: string;
	value: unknown;
	updatedAt: string;
}
