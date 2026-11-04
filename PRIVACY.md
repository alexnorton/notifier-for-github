# Privacy information: Notifier for GitHub (local OAuth)

This extension displays GitHub notification counts and, when enabled, desktop notifications. It connects to github.com and api.github.com over HTTPS. It has no developer-operated server, advertising, analytics, or telemetry.

## GitHub authentication and requests

When you choose Connect to GitHub, the extension exchanges an OAuth device code with GitHub. After you authorize the app on GitHub, the extension receives an access token and, if token expiration is enabled, a refresh token. It sends these authentication credentials only to GitHub to authenticate API requests and renew access.

Authenticated requests retrieve your GitHub account identity and notification threads. Requests include the timestamps and pagination parameters needed to retrieve notifications. The extension periodically checks notifications while connected. Clicking a notification opens the GitHub inbox in a new Firefox tab. GitHub processes these requests under its own privacy policy: https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement

The extension requests only the notifications OAuth scope; GitHub presents it during authorization. Organization access is subject to the organization's policies and approval.

## Browser storage and permissions

Access and refresh tokens, the account login, a polling timestamp, and preferences are stored in Firefox's local extension storage. The extension does not use Firefox Sync.

The optional notifications permission enables desktop notifications. The extension does not monitor tab URLs or upload browsing history.

## Removing data and access

Disconnect removes local account data and dismisses the extension’s desktop notifications. Preferences remain. Revoking access under https://github.com/settings/applications invalidates the app's GitHub authorization. You may also remove the extension through Firefox settings.

Temporary extension removal can leave local extension storage behind; use Disconnect when you want this extension's credentials removed.
