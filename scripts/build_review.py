"""Reproduce the unsigned extension from a submitted source archive."""

import json
import os
from pathlib import Path
import shutil
import subprocess


ROOT = Path(__file__).resolve().parent.parent


def build(client_id):
    """Build with the public client ID and include the disclosure and license."""
    if not isinstance(client_id, str) or not client_id.strip():
        raise ValueError("A nonempty public OAuth client ID is required")
    distribution = ROOT / "distribution"
    if distribution.exists():
        shutil.rmtree(distribution)
    environment = dict(os.environ, GITHUB_OAUTH_APP_CLIENT_ID=client_id)
    subprocess.run(["npm", "run", "build"], cwd=ROOT, env=environment, check=True)
    for filename in ("license", "PRIVACY.md"):
        shutil.copyfile(ROOT / filename, distribution / filename)


if __name__ == "__main__":
    config_path = ROOT / "review-config.json"
    if not config_path.is_file():
        raise SystemExit("Run this script from the signing source archive, which contains review-config.json.")
    config = json.loads(config_path.read_text())
    subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=ROOT, check=True)
    build(config["githubOAuthAppClientId"])
