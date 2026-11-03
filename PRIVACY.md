# Privacy information: Notifier for GitHub (local OAuth)

This extension displays GitHub notification counts and, when enabled, desktop notifications and sounds. It connects to github.com and api.github.com over HTTPS. It has no developer-operated server, advertising, analytics, or telemetry.

## GitHub authentication and requests

When you choose Connect to GitHub, the extension exchanges an OAuth device code with GitHub. After you authorize the app on GitHub, the extension receives an access token and, if token expiration is enabled, a refresh token. It sends these authentication credentials only to GitHub to authenticate API requests and renew access.

Authenticated requests retrieve your GitHub account identity, notification threads, and optionally repository and issue/PR/comment details. Requests include the identifiers and timestamps needed to retrieve those resources. The extension periodically checks notifications while connected. Clicking a notification opens its GitHub page in Firefox. GitHub processes these requests under its own privacy policy: https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement

The default OAuth scope is notifications. You can separately choose the broad repo scope for repository details and filtering; GitHub presents the requested scopes during authorization. Organization access is subject to the organization's policies and approval.

## Browser storage and permissions

Access and refresh tokens, cached account information, polling timestamps, and desktop notification details are stored in Firefox's local extension storage. Tokens are not stored in Firefox Sync.

Preferences and repository filter selections use Firefox's storage.sync API. Firefox may synchronize these settings, including selected repository owner/name identifiers, through your Mozilla account when Firefox Sync is enabled. Mozilla's privacy information is available at https://www.mozilla.org/privacy/firefox/

The optional tabs permission supports reusing notification tabs and detecting when to refresh the count after you navigate to GitHub notifications, issues, or pull requests. Tab URLs are checked inside the browser; the extension does not upload your browsing history. The optional notifications permission enables desktop notifications.

## Removing data and access

Disconnect removes the local access and refresh tokens, cached account identity, notification cache, polling timestamp, and repository filter selections. Other preferences remain. Revoking access under https://github.com/settings/applications invalidates the app's GitHub authorization. You may also remove the extension and manage Firefox Sync through Firefox settings.

Temporary extension removal can leave local extension storage behind; use Disconnect when you want this extension's credentials removed.
