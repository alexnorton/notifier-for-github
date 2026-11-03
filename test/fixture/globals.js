// This script tries to simulate a browser environment required by the extension
// Instead of polluting node global scope with all possible properties from JSDOM, only required properties are added

import {URLSearchParams} from 'url';
import sinonChrome from 'sinon-chrome';

global.URLSearchParams = URLSearchParams;

global.browser = sinonChrome;
global.window = {
	console: {}
};

// Required for `webext-options-sync`
global.chrome = global.browser;
global.location = new URL('https://github.com');

// Firefox's Web Locks serialize credential updates across extension pages.
let authLock = Promise.resolve();
Object.defineProperty(global, 'navigator', {
	configurable: true,
	value: {
		userAgent: 'Firefox',
		locks: {
			request(name, callback) {
				const result = authLock.then(callback);
				authLock = result.catch(() => {});
				return result;
			}
		}
	}
});
