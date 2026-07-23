export interface LibraryPreview {
	id: string;
	title: string;
	author: string;
	status: 'Continue listening' | 'Active binge' | 'Current';
	episodeTitle: string;
	progress: number;
	remainingLabel: string;
	accent: string;
	initials: string;
}

export const libraryPreview: LibraryPreview[] = [
	{
		id: 'field-notes',
		title: 'Field Notes',
		author: 'Mara Ellis',
		status: 'Continue listening',
		episodeTitle: 'The long way through',
		progress: 0.62,
		remainingLabel: '8 episodes · 6h 20m',
		accent: '#cf4e31',
		initials: 'FN'
	},
	{
		id: 'signal-path',
		title: 'The Signal Path',
		author: 'Arden Audio',
		status: 'Active binge',
		episodeTitle: 'Next: A city made of switches',
		progress: 0,
		remainingLabel: '14 episodes · 11h 5m',
		accent: '#2597a3',
		initials: 'SP'
	},
	{
		id: 'morning-brief',
		title: 'Morning Brief',
		author: 'Northstar News',
		status: 'Current',
		episodeTitle: 'Today: Thursday, July 23',
		progress: 0,
		remainingLabel: '1 new episode · 24m',
		accent: '#dda83e',
		initials: 'MB'
	}
];
