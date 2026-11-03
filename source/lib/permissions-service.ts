export async function queryPermission(permission: string) {
	try {
		return await browser.permissions.contains({ permissions: [permission] });
	} catch (error) {
		console.log(error);
		return false;
	}
}

export async function requestPermission(permission: string) {
	if (permission !== 'tabs' && permission !== 'notifications') return false;
	try {
		return await browser.permissions.request({ permissions: [permission] });
	} catch (error) {
		console.log(error);
		return false;
	}
}
