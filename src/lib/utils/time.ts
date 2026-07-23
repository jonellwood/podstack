export function formatDuration(totalSeconds: number): string {
	const safeSeconds = Math.max(0, Math.floor(totalSeconds));
	const hours = Math.floor(safeSeconds / 3600);
	const minutes = Math.floor((safeSeconds % 3600) / 60);

	if (hours > 0) return `${hours}h ${minutes}m`;
	return `${minutes}m`;
}
