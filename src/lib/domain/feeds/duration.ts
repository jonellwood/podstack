export function parseDuration(value?: string | null): number | undefined {
	if (!value) return undefined;
	const trimmed = value.trim();
	if (!trimmed) return undefined;

	if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
		return Math.max(0, Math.round(Number(trimmed)));
	}

	const parts = trimmed.split(':').map(Number);
	if (parts.some((part) => !Number.isFinite(part)) || parts.length < 2 || parts.length > 3) {
		return undefined;
	}

	const [hours, minutes, seconds] = parts.length === 3 ? parts : [0, parts[0], parts[1]];
	if (minutes < 0 || seconds < 0 || minutes >= 60 || seconds >= 60 || hours < 0) {
		return undefined;
	}
	return hours * 3600 + minutes * 60 + seconds;
}
