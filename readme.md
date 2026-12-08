# Notifier for GitHub — Firefox OAuth fork

A personal fork of [sindresorhus/notifier-for-github](https://github.com/sindresorhus/notifier-for-github) using GitHub OAuth device flow instead of personal access tokens. Supports github.com on desktop Firefox 142 or newer, with unread counts and optional desktop notifications. Toolbar and notification clicks open the GitHub inbox in a new tab.

## Setup

1. Register an **OAuth App** in [GitHub developer settings](https://github.com/settings/developers). Enable **Device Flow** and use `http://localhost/` as the callback URL (unused by device flow).
2. Copy `.env.example` to `.env` and set `GITHUB_OAUTH_APP_CLIENT_ID` to your app's public client ID. No client secret is needed. Token expiration can remain enabled; refresh is supported.
3. With Node.js 26.13.0 and npm installed:

   ```sh
   npm ci
   npm run build
   ```

4. In Firefox, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `distribution/manifest.json`.
5. Open the extension's options, click **Connect to GitHub**, and follow the device-code instructions. Keep options open until connected.

The extension requests only the `notifications` OAuth scope. Organization resources may require app approval and SSO. Previously granted `repo` access is not automatically revoked; revoke the app before reconnecting if you want to remove it.

Credentials, preferences, and the polling timestamp stay in local extension storage. **Disconnect** clears credentials and account caches; revoke the app in [GitHub settings](https://github.com/settings/applications) to remove its authorization. See [PRIVACY.md](PRIVACY.md).

## Permanent installation

Temporary add-ons are removed when Firefox restarts. For permanent installation in standard Firefox, obtain an unlisted Mozilla signature:

```sh
npm run package:signing
```

This writes an unsigned extension ZIP, matching source ZIP, reviewer notes, and checksums to `artifacts/signing/<version>/`. The source ZIP includes the public client ID needed to reproduce the build; `.env`, user tokens, and signing credentials are excluded.

Submit the unsigned ZIP at the [Mozilla Developer Hub](https://addons.mozilla.org/developers/), choosing **On your own**. Attach the source ZIP and reviewer notes. Install the resulting signed XPI through `about:addons` → gear menu → **Install Add-on From File…**. For updates, increment `source/manifest.json`'s version, keep the extension ID, and repeat.

### Sign with GitHub Actions

Generate API credentials on [Mozilla's API credentials page](https://addons.mozilla.org/en-US/developers/addon/api/key/) using the account that owns the add-on if it has already been submitted. In your GitHub fork, open **Settings → Secrets and variables → Actions** and add:

| Name | Where to add it | Value |
| --- | --- | --- |
| `WEB_EXT_API_KEY` | Repository secret | Mozilla JWT issuer |
| `WEB_EXT_API_SECRET` | Repository secret | Mozilla JWT secret |
| `OAUTH_APP_CLIENT_ID` | Repository variable | Public GitHub OAuth client ID from `.env` |

Use a manifest version that has yet to be submitted to Mozilla. From **Actions → Sign Firefox extension → Run workflow**, select the default branch. The workflow checks the build, submits it for unlisted signing with the matching source archive, and saves the signed XPI in the `signed-firefox-extension` artifact. Extract the artifact and install the XPI as above. If the run times out while Mozilla is reviewing, check the version in the Developer Hub before retrying. When Mozilla signs it, the XPI will be available there.

## Development

```sh
npm run check
npm run watch
```

Application code, tests, and build scripts use TypeScript. Node runs tests and scripts natively; esbuild bundles the Firefox code. `npm run check` runs Biome, TypeScript checking, native Node tests, the build, and Mozilla validation. [REVIEW_BUILD.md](REVIEW_BUILD.md) describes rebuilding a signing submission. This fork has its own extension ID; disable the store version to avoid duplicate notifications.

MIT license; upstream copyright notices are retained in [license](license).
