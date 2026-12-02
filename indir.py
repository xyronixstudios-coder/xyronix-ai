import os
import requests
from tqdm import tqdm
from concurrent.futures import ThreadPoolExecutor

REPO = "xyronixstudios-coder/xyronix-ai"
TOKEN = input("GitHub Token: ")

headers = {
    "Authorization": f"Bearer {TOKEN}",
    "Accept": "application/vnd.github+json"
}

api = f"https://api.github.com/repos/{REPO}/actions/runs"
runs = requests.get(api, headers=headers).json()["workflow_runs"]
run_id = runs[0]["id"]

url = f"https://api.github.com/repos/{REPO}/actions/runs/{run_id}/artifacts"
artifacts = requests.get(url, headers=headers).json()["artifacts"]

def download(name):
    artifact = next(a for a in artifacts if a["name"] == name)
    response = requests.get(
        artifact["archive_download_url"],
        headers=headers,
        stream=True
    )
    response.raise_for_status()

    os.makedirs(f"indir/{name}", exist_ok=True)
    total = int(response.headers.get("content-length", 0))

    with open(f"indir/{name}/{name}.zip", "wb") as f:
        with tqdm(total=total, unit="B", unit_scale=True, desc=name) as bar:
            for chunk in response.iter_content(1024 * 1024):
                if chunk:
                    f.write(chunk)
                    bar.update(len(chunk))

    print(f"{name} tamamlandı!")

with ThreadPoolExecutor(max_workers=2) as pool:
    list(pool.map(download, ["linux", "windows"]))
