export interface CompletionPolicy {
	completionPercent: number;
	remainingSeconds: number;
}

export function shouldComplete(
	positionSeconds: number,
	durationSeconds: number,
	policy: CompletionPolicy
): boolean {
	if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return false;
	const position = Math.max(0, positionSeconds);
	const percent = Math.min(1, Math.max(0, policy.completionPercent));
	const remaining = Math.max(0, durationSeconds - position);
	return position / durationSeconds >= percent || remaining <= Math.max(0, policy.remainingSeconds);
}
