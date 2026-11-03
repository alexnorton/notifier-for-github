"""Build local, unsigned AMO submission files without uploading anything."""

import hashlib
import json
from pathlib import Path
import platform
import subprocess
import zipfile

from build_review import ROOT, build


def zip_bytes(path, entries):
    # Stable timestamps and permissions make repeated packaging reproducible.
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, contents in sorted(entries.items()):
            info = zipfile.ZipInfo(name, date_time=(2020, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, contents)


def collect_files(directory):
    files = {}
    for path in directory.rglob("*"):
        if path.is_file() and not any(part in {".DS_Store", "__pycache__"} for part in path.parts):
            if path.is_symlink():
                raise ValueError(f"Refusing to package symlink: {path.relative_to(ROOT)}")
            files[path.relative_to(directory).as_posix()] = path.read_bytes()
    return files


def main():
    # Node's dotenv parser reads only the value the build actually uses. Never
    # copy the original .env, which could contain unrelated private settings.
    command = ["node"]
    if (ROOT / ".env").is_file():
        command.append("--env-file=.env")
    command += ["--input-type=module", "--eval", "process.stdout.write(JSON.stringify(process.env.GITHUB_OAUTH_APP_CLIENT_ID || ''))"]
    client_id = json.loads(subprocess.check_output(command, cwd=ROOT, text=True))
    build(client_id)
    subprocess.run(["npm", "exec", "--", "addons-linter", "distribution", "--self-hosted", "--warnings-as-errors"], cwd=ROOT, check=True)

    manifest = json.loads((ROOT / "distribution/manifest.json").read_text())
    version = manifest["version"]
    output = ROOT / "artifacts/signing" / version
    output.mkdir(parents=True, exist_ok=True)
    prefix = f"notifier-for-github-oauth-{version}"
    extension_path = output / f"{prefix}-unsigned.zip"
    source_path = output / f"{prefix}-sources.zip"
    zip_bytes(extension_path, collect_files(ROOT / "distribution"))

    # An allowlist keeps .env, browser data, Git history, dependency directories,
    # operating-system files and previous artifacts out of the source package.
    sources = {}
    for dirname in ("source", "test", "scripts"):
        sources.update({f"{dirname}/{name}": contents for name, contents in collect_files(ROOT / dirname).items()})
    for filename in ("package.json", "package-lock.json", "tsconfig.json", "biome.json", ".node-version", ".editorconfig", ".env.example", "license", "readme.md", "PRIVACY.md", "REVIEW_BUILD.md"):
        sources[filename] = (ROOT / filename).read_bytes()
    sources["review-config.json"] = (json.dumps({"githubOAuthAppClientId": client_id}, indent=2) + "\n").encode()
    build_info = {
        "version": version,
        "node": subprocess.check_output(["node", "--version"], text=True).strip(),
        "npm": subprocess.check_output(["npm", "--version"], text=True).strip(),
        "python": platform.python_version(),
        "system": platform.system(),
        "systemRelease": platform.release(),
        "architecture": platform.machine(),
    }
    sources["build-info.json"] = (json.dumps(build_info, indent=2) + "\n").encode()
    zip_bytes(source_path, sources)

    (output / "PRIVACY.md").write_bytes((ROOT / "PRIVACY.md").read_bytes())
    (output / "REVIEWER_NOTES.md").write_text(
        "Unlisted personal OAuth fork of sindresorhus/notifier-for-github.\n\n"
        "Attach the matching source ZIP. Build instructions: REVIEW_BUILD.md.\n"
        "The included public OAuth client ID needs no secret. To test, use your\n"
        "own GitHub account with Connect to GitHub in the extension options.\n"
        "The default scope is notifications; repo access is optional.\n"
        "See PRIVACY.md for authentication, GitHub requests, and local storage.\n"
    )
    sums = "".join(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n" for path in (extension_path, source_path))
    (output / "SHA256SUMS").write_text(sums)
    print(f"Prepared unsigned signing files in {output.relative_to(ROOT)}")
    print(f"Extension upload: {extension_path.name}")
    print(f"Source upload: {source_path.name}")


if __name__ == "__main__":
    main()
