import { writable } from 'svelte/store';
import type { Episode, Podcast } from '$lib/types/domain';

export interface PlayerSnapshot {
	episode?: Episode;
	podcast?: Podcast;
	playing: boolean;
	loading: boolean;
	currentTime: number;
	duration: number;
	playbackRate: number;
	sleepEndsAt?: number;
	caughtUp?: boolean;
	error?: string;
}

export const playerState = writable<PlayerSnapshot>({
	playing: false,
	loading: false,
	currentTime: 0,
	duration: 0,
	playbackRate: 1
});
