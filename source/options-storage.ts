import { settingsStore } from './lib/settings-store.ts';
import type { Options } from './types.ts';

export default settingsStore<Options>('options', {
	showDesktopNotif: false,
	onlyParticipating: false,
	reuseTabs: false,
	updateCountOnNavigation: false,
	filterNotifications: false,
});
