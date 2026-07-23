import { get } from 'svelte/store';
import { db } from '$lib/db/dexie';
import { isEpisodeEligible } from '$lib/domain/library/episode-browser';
import { shouldComplete } from '$lib/domain/playback/completion';
import { playerState } from '$lib/stores/player.store';
import type { Episode, EpisodeState, Podcast, Subscription } from '$lib/types/domain';
import {
	applyCaughtUpChoice,
	reconcileSubscriptionLifecycle,
	type CaughtUpChoice
} from './lifecycle.service';
import {
	clearAutomaticQueueForSubscription,
	ensureEpisodeQueued,
	firstQueueItem,
	firstQueueItemForPodcast,
	nextQueueItemAfter,
	refillSubscriptionQueue,
	removeEpisodeFromQueue
} from './queue.service';

export class AudioService {
	private audio?: HTMLAudioElement;
	private episode?: Episode;
	private podcast?: Podcast;
	private subscription?: Subscription;
	private pendingPosition = 0;
	private lastPersistedAt = 0;
	private sleepTimer?: ReturnType<typeof setTimeout>;
	private switchingEpisode = false;
	private advancing = false;

	attach(audio: HTMLAudioElement): () => void {
		this.audio = audio;
		audio.preload = 'metadata';

		const loaded = () => {
			if (this.pendingPosition > 0 && Number.isFinite(audio.duration)) {
				audio.currentTime = Math.min(this.pendingPosition, Math.max(0, audio.duration - 1));
				this.pendingPosition = 0;
			}
			this.patch({
				loading: false,
				duration: Number.isFinite(audio.duration) ? audio.duration : 0,
				currentTime: audio.currentTime
			});
		};
		const timeUpdate = () => {
			this.patch({
				currentTime: audio.currentTime,
				duration: Number.isFinite(audio.duration) ? audio.duration : 0
			});
			if (Date.now() - this.lastPersistedAt >= 5000) void this.persistProgress();
			const skipOutro = this.subscription?.skipOutroSeconds ?? 0;
			if (
				!this.advancing &&
				skipOutro > 0 &&
				Number.isFinite(audio.duration) &&
				audio.duration - audio.currentTime <= skipOutro
			) {
				void this.handleEnded();
			}
		};
		const playing = () => this.patch({ playing: true, loading: false, error: undefined });
		const paused = () => {
			this.patch({ playing: false });
			if (!this.switchingEpisode) void this.persistProgress();
		};
		const waiting = () => this.patch({ loading: true });
		const ended = () => void this.handleEnded();
		const failed = () =>
			this.patch({ playing: false, loading: false, error: 'Audio playback failed.' });

		audio.addEventListener('loadedmetadata', loaded);
		audio.addEventListener('durationchange', loaded);
		audio.addEventListener('timeupdate', timeUpdate);
		audio.addEventListener('playing', playing);
		audio.addEventListener('pause', paused);
		audio.addEventListener('waiting', waiting);
		audio.addEventListener('ended', ended);
		audio.addEventListener('error', failed);
		this.installMediaSession();
		void this.restoreLastEpisode();

		return () => {
			audio.removeEventListener('loadedmetadata', loaded);
			audio.removeEventListener('durationchange', loaded);
			audio.removeEventListener('timeupdate', timeUpdate);
			audio.removeEventListener('playing', playing);
			audio.removeEventListener('pause', paused);
			audio.removeEventListener('waiting', waiting);
			audio.removeEventListener('ended', ended);
			audio.removeEventListener('error', failed);
			if (this.audio === audio) this.audio = undefined;
		};
	}

	async loadEpisode(episodeId: string, autoplay = true): Promise<void> {
		if (!this.audio) throw new Error('The audio player is not ready.');
		const episode = await db.episodes.get(episodeId);
		if (!episode) throw new Error('Episode audio is no longer available.');
		const [podcast, subscription, state] = await Promise.all([
			db.podcasts.get(episode.podcastId),
			db.subscriptions.where('podcastId').equals(episode.podcastId).first(),
			db.episodeStates.get(episode.id)
		]);
		if (!podcast) throw new Error('Podcast metadata is missing.');

		if (this.episode?.id !== episode.id) {
			this.switchingEpisode = true;
			await this.persistProgress();
			this.audio.pause();
			this.episode = episode;
			this.podcast = podcast;
			this.subscription = subscription;
			this.pendingPosition = state?.played
				? 0
				: Math.max(state?.progressSeconds ?? 0, subscription?.skipIntroSeconds ?? 0);
			this.advancing = false;
			this.audio.src = episode.enclosureUrl;
			this.audio.playbackRate = subscription?.playbackSpeed ?? 1;
			this.audio.load();
			void db.settings.put({
				key: 'player.currentEpisodeId',
				value: episode.id,
				updatedAt: new Date().toISOString()
			});
			await ensureEpisodeQueued(episode.id);
			if (subscription) {
				await refillSubscriptionQueue(subscription.id, subscription.mode === 'current' ? 1 : 5);
			}
			playerState.set({
				episode,
				podcast,
				playing: false,
				loading: true,
				currentTime: this.pendingPosition,
				duration: episode.durationSeconds ?? state?.durationSecondsObserved ?? 0,
				playbackRate: this.audio.playbackRate,
				caughtUp: false
			});
			this.updateMediaMetadata();
			this.switchingEpisode = false;
		}

		if (autoplay) await this.play();
	}

	async play(): Promise<void> {
		if (!this.audio || !this.episode) return;
		try {
			await this.audio.play();
		} catch (error) {
			this.patch({
				playing: false,
				loading: false,
				error: error instanceof Error ? error.message : 'Playback could not start.'
			});
		}
	}

	pause(): void {
		this.audio?.pause();
	}

	toggle(): void {
		if (this.audio?.paused) void this.play();
		else this.pause();
	}

	retry(): void {
		if (!this.audio || !this.episode) return;
		this.pendingPosition = this.audio.currentTime || get(playerState).currentTime;
		this.audio.src = this.episode.enclosureUrl;
		this.audio.load();
		this.patch({ loading: true, error: undefined });
		void this.play();
	}

	seekTo(seconds: number): void {
		if (!this.audio || !Number.isFinite(seconds)) return;
		const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : seconds;
		this.audio.currentTime = Math.min(Math.max(0, seconds), duration);
		this.patch({ currentTime: this.audio.currentTime });
	}

	seekBy(seconds: number): void {
		this.seekTo((this.audio?.currentTime ?? 0) + seconds);
	}

	setPlaybackRate(rate: number): void {
		if (!this.audio) return;
		const safeRate = Math.min(3, Math.max(0.5, rate));
		this.audio.playbackRate = safeRate;
		this.patch({ playbackRate: safeRate });
		if (this.subscription) {
			this.subscription = {
				...this.subscription,
				playbackSpeed: safeRate,
				updatedAt: new Date().toISOString()
			};
			void db.subscriptions.put(this.subscription);
		}
	}

	setSleepTimer(minutes?: number): void {
		clearTimeout(this.sleepTimer);
		this.sleepTimer = undefined;
		if (!minutes) {
			this.patch({ sleepEndsAt: undefined });
			return;
		}
		const sleepEndsAt = Date.now() + minutes * 60_000;
		this.sleepTimer = setTimeout(() => {
			this.pause();
			this.patch({ sleepEndsAt: undefined });
		}, minutes * 60_000);
		this.patch({ sleepEndsAt });
	}

	async chooseCaughtUp(choice: CaughtUpChoice): Promise<void> {
		if (!this.subscription) return;
		const updated = await applyCaughtUpChoice(this.subscription.id, choice);
		if (!updated) return;
		this.subscription = updated;
		this.patch({ caughtUp: false });
		if (choice === 'resume') {
			await refillSubscriptionQueue(updated.id, updated.mode === 'current' ? 1 : 5);
			const next = await firstQueueItemForPodcast(updated.podcastId);
			if (next) await this.loadEpisode(next.episodeId, true);
		} else {
			await clearAutomaticQueueForSubscription(updated.id);
		}
	}

	async playNext(): Promise<void> {
		if (!this.episode) return;
		let nextItem = await nextQueueItemAfter(this.episode.id);
		if (!nextItem && this.subscription) {
			await refillSubscriptionQueue(
				this.subscription.id,
				this.subscription.mode === 'current' ? 1 : 5
			);
			nextItem = await nextQueueItemAfter(this.episode.id);
		}
		if (nextItem) {
			await this.loadEpisode(nextItem.episodeId, true);
			return;
		}
		const next = await this.findAdjacent(1);
		if (next) await this.loadEpisode(next.id, true);
	}

	async playPrevious(): Promise<void> {
		if ((this.audio?.currentTime ?? 0) > 10) {
			this.seekTo(0);
			return;
		}
		const previous = await this.findAdjacent(-1);
		if (previous) await this.loadEpisode(previous.id, true);
	}

	private async persistProgress(forceComplete = false): Promise<void> {
		if (!this.episode || !this.audio) return;
		const currentTime = this.audio.currentTime;
		const duration = Number.isFinite(this.audio.duration)
			? this.audio.duration
			: (this.episode.durationSeconds ?? 0);
		const existing = await db.episodeStates.get(this.episode.id);
		const complete =
			forceComplete ||
			shouldComplete(currentTime, duration, {
				completionPercent: this.subscription?.completionPercent ?? 0.9,
				remainingSeconds: 30
			});
		const now = new Date().toISOString();
		const state: EpisodeState = {
			episodeId: this.episode.id,
			progressSeconds: complete ? duration : currentTime,
			durationSecondsObserved: duration || existing?.durationSecondsObserved,
			played: complete,
			completedAt: complete ? (existing?.completedAt ?? now) : existing?.completedAt,
			excluded: existing?.excluded ?? false,
			starred: existing?.starred,
			downloaded: existing?.downloaded,
			lastPlayedAt: now,
			updatedAt: now
		};
		await db.episodeStates.put(state);
		this.lastPersistedAt = Date.now();
	}

	private async handleEnded(): Promise<void> {
		if (this.advancing) return;
		this.advancing = true;
		this.audio?.pause();
		this.patch({ playing: false });
		const queuedNext = this.episode ? await nextQueueItemAfter(this.episode.id) : undefined;
		await this.persistProgress(true);
		if (this.episode) await removeEpisodeFromQueue(this.episode.id);
		const lifecycle = this.subscription
			? await reconcileSubscriptionLifecycle(this.subscription.id)
			: undefined;
		if (lifecycle?.subscription) this.subscription = lifecycle.subscription;
		if (this.subscription) {
			if (this.subscription.status === 'active') {
				await refillSubscriptionQueue(
					this.subscription.id,
					this.subscription.mode === 'current' ? 1 : 5
				);
			} else {
				await clearAutomaticQueueForSubscription(this.subscription.id);
			}
		}
		const nextItem =
			this.subscription?.status === 'active'
				? (queuedNext ?? (await firstQueueItem()))
				: await firstQueueItem();
		if (nextItem) {
			await this.loadEpisode(nextItem.episodeId, true);
		} else if (lifecycle?.decision?.caughtUp) {
			this.patch({ caughtUp: true });
		}
		this.advancing = false;
	}

	private async restoreLastEpisode(): Promise<void> {
		const setting = await db.settings.get('player.currentEpisodeId');
		if (typeof setting?.value !== 'string' || this.episode || !this.audio) return;
		try {
			await this.loadEpisode(setting.value, false);
		} catch {
			// A removed or unavailable last episode should not prevent the app shell from loading.
		}
	}

	private async findAdjacent(direction: 1 | -1): Promise<Episode | undefined> {
		if (!this.episode || !this.subscription) return undefined;
		const episodes = await db.episodes
			.where('podcastId')
			.equals(this.episode.podcastId)
			.sortBy('publishedAt');
		const currentIndex = episodes.findIndex((episode) => episode.id === this.episode?.id);
		if (currentIndex < 0) return undefined;
		const states = await db.episodeStates.bulkGet(episodes.map((episode) => episode.id));
		const stateMap = new Map(
			states.filter((state) => state !== undefined).map((state) => [state.episodeId, state])
		);

		for (
			let index = currentIndex + direction;
			index >= 0 && index < episodes.length;
			index += direction
		) {
			const candidate = episodes[index];
			if (
				direction === -1 ||
				isEpisodeEligible(candidate, this.subscription, stateMap.get(candidate.id))
			) {
				return candidate;
			}
		}
		return undefined;
	}

	private patch(patch: Partial<ReturnType<typeof getPlayerState>>): void {
		playerState.update((state) => ({ ...state, ...patch }));
		this.updateMediaPosition();
	}

	private installMediaSession(): void {
		if (!('mediaSession' in navigator)) return;
		const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
			try {
				navigator.mediaSession.setActionHandler(action, handler);
			} catch {
				// Media Session implementations expose different action subsets.
			}
		};
		setHandler('play', () => void this.play());
		setHandler('pause', () => this.pause());
		setHandler('seekbackward', (details) => this.seekBy(-(details.seekOffset ?? 15)));
		setHandler('seekforward', (details) => this.seekBy(details.seekOffset ?? 30));
		setHandler('seekto', (details) => {
			if (details.seekTime !== undefined) this.seekTo(details.seekTime);
		});
		setHandler('previoustrack', () => void this.playPrevious());
		setHandler('nexttrack', () => void this.playNext());
	}

	private updateMediaMetadata(): void {
		if (!('mediaSession' in navigator) || !this.episode || !this.podcast) return;
		navigator.mediaSession.metadata = new MediaMetadata({
			title: this.episode.title,
			artist: this.podcast.author,
			album: this.podcast.title,
			artwork: this.episode.artworkUrl
				? [{ src: this.episode.artworkUrl }]
				: this.podcast.artworkUrl
					? [{ src: this.podcast.artworkUrl }]
					: []
		});
	}

	private updateMediaPosition(): void {
		if (!('mediaSession' in navigator) || !this.audio) return;
		const duration = this.audio.duration;
		if (!Number.isFinite(duration) || duration <= 0) return;
		try {
			navigator.mediaSession.setPositionState({
				duration,
				playbackRate: this.audio.playbackRate,
				position: Math.min(this.audio.currentTime, duration)
			});
		} catch {
			// Some browser implementations reject updates while media is changing.
		}
	}
}

function getPlayerState() {
	return get(playerState);
}

export const audioService = new AudioService();
