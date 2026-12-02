#!/usr/bin/env python3
"""
Xyronix AI GitHub Actions artifact downloader.

Downloads the latest successful workflow run's artifacts sequentially:
1. Linux
2. Windows

Requires: aria2c, Python 3, requests
Install on Debian/Ubuntu: sudo apt install aria2
"""

import getpass
import os
import shutil
import subprocess
import sys
from pathlib import Path

import requests

REPO = "xyronixstudios-coder/xyronix-ai"
API = f"https://api.github.com/repos/{REPO}"
OUTPUT_DIR = Path("indir")

# aria2 connection settings. GitHub's CDN/server may impose its own limits.
ARIA2_ARGS = [
    "--max-connection-per-server=16",
    "--split=16",
    "--min-split-size=1M",
    "--file-allocation=none",
    "--continue=true",
    "--auto-file-renaming=false",
    "--allow-overwrite=true",
    "--summary-interval=1",
    "--console-log-level=notice",
    "--download-result=full",
    "--retry-wait=2",
    "--max-tries=5",
    "--timeout=30",
    "--connect-timeout=15",
]


def fail(message: str) -> None:
    print(f"\nHATA: {message}", file=sys.stderr)
    raise SystemExit(1)


def main() -> None:
    if shutil.which("aria2c") is None:
        fail("aria2c bulunamadı. Debian/Ubuntu için: sudo apt install aria2")

    token = os.environ.get("GITHUB_TOKEN") or getpass.getpass("GitHub Token: ").strip()
    if not token:
        fail("GitHub token boş olamaz.")

    session = requests.Session()
    session.headers.update({
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Xyronix-AI-artifact-downloader",
    })

    try:
        response = session.get(f"{API}/actions/runs", params={"per_page": 100}, timeout=30)
        response.raise_for_status()
        runs = response.json().get("workflow_runs", [])
    except requests.RequestException as exc:
        fail(f"GitHub Actions çalıştırmaları alınamadı: {exc}")

    successful_runs = [
        run for run in runs
        if run.get("status") == "completed" and run.get("conclusion") == "success"
    ]
    if not successful_runs:
        fail("Başarılı ve tamamlanmış bir GitHub Actions çalıştırması bulunamadı.")

    run = successful_runs[0]
    run_id = run["id"]
    print(f"Seçilen başarılı workflow: #{run_id}")
    print(f"Başlık: {run.get('display_title', 'Bilinmiyor')}")
    print(f"Commit: {run.get('head_sha', 'Bilinmiyor')[:12]}")

    try:
        response = session.get(
            f"{API}/actions/runs/{run_id}/artifacts",
            params={"per_page": 100},
            timeout=30,
        )
        response.raise_for_status()
        artifacts = response.json().get("artifacts", [])
    except requests.RequestException as exc:
        fail(f"Artifact listesi alınamadı: {exc}")

    if not artifacts:
        fail("Seçilen workflow içinde artifact bulunamadı.")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # Deliberately sequential: Linux finishes before Windows starts.
    for name in ("linux", "windows"):
        artifact = next(
            (item for item in artifacts
             if item.get("name") == name and not item.get("expired")),
            None,
        )
        if artifact is None:
            available = ", ".join(item.get("name", "?") for item in artifacts)
            fail(f"'{name}' artifact'i bulunamadı. Mevcut artifact'ler: {available}")

        print(f"\n{'=' * 56}")
        print(f"{name.upper()} indiriliyor...")
        print(f"Boyut: {artifact.get('size_in_bytes', 0) / (1024 * 1024):.1f} MiB")
        print(f"{'=' * 56}")

        # Ask GitHub's API for the short-lived signed CDN URL.
        # The token is NOT passed to aria2c or exposed to the CDN URL.
        try:
            download_response = session.get(
                artifact["archive_download_url"],
                allow_redirects=False,
                stream=True,
                timeout=30,
            )
            if download_response.status_code not in (301, 302, 303, 307, 308):
                download_response.raise_for_status()
                fail(
                    f"GitHub indirme bağlantısı beklenen yönlendirmeyi vermedi "
                    f"(HTTP {download_response.status_code})."
                )
            download_url = download_response.headers.get("Location")
            download_response.close()
            if not download_url:
                fail("GitHub indirme yönlendirmesinde Location başlığı yok.")
        except requests.RequestException as exc:
            fail(f"{name} indirme bağlantısı alınamadı: {exc}")

        target_dir = OUTPUT_DIR / name
        target_dir.mkdir(parents=True, exist_ok=True)
        output_name = f"{name}.zip"

        command = [
            "aria2c",
            *ARIA2_ARGS,
            "--dir", str(target_dir),
            "--out", output_name,
            download_url,
        ]

        result = subprocess.run(command)
        if result.returncode != 0:
            fail(
                f"{name} indirmesi başarısız oldu (aria2c çıkış kodu "
                f"{result.returncode}). Kısmi dosya korunmuştur; tekrar çalıştırınca "
                "aria2c devam etmeyi deneyebilir."
            )

        output_file = target_dir / output_name
        if not output_file.is_file() or output_file.stat().st_size == 0:
            fail(f"{name} dosyası oluşmadı veya boş: {output_file}")

        print(f"\n{name.upper()} tamamlandı: {output_file}")
        print(f"İndirilen: {output_file.stat().st_size / (1024 * 1024):.1f} MiB")

    print("\nİki indirme de tamamlandı: önce Linux, ardından Windows.")


if __name__ == "__main__":
    main()
