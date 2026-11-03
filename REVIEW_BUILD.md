# Rebuild a signing submission

Extract the source ZIP and run from its root using Node.js **26.13.0**, npm **11.20.0**, and Python **3.9+** on macOS or Linux. Install Node from https://nodejs.org/en/download. The packaging machine's exact environment is recorded in `build-info.json`.

```sh
python3 scripts/build_review.py
```

The script installs the locked dependencies with `npm ci`, rebuilds the TypeScript sources with esbuild, and copies the license and privacy disclosure into `distribution/`. Compare those files byte-for-byte with the unsigned extension ZIP. The build needs access to the npm registry, but no GitHub account or secret.

The generated `review-config.json` supplies the public OAuth client ID embedded in the extension. The original `.env` is excluded. Keep the lockfile unchanged to reproduce the output. Minification and source maps are disabled; no remote code is executed.

To test, install the extension, open options, and select **Connect to GitHub**. Authorize the displayed device code using a reviewer-controlled GitHub account. The extension verifies identity and notification access before connecting; an empty badge means zero unread notifications. Organization resources may require approval. See [readme.md](readme.md) for setup/scopes and [PRIVACY.md](PRIVACY.md) for data handling.
