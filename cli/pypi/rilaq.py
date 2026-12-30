import json
import os
import re
import sys
from getopt import GetoptError, gnu_getopt
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

__version__ = "0.1.1"

SITE = "https://rilaq.com"
HELP = """Free 3D gun models for games from rilaq.com

  rilaq list [word]          Show all models, or those that match a word
  rilaq download <name>...   Download one or more models

  --image          Download the picture of the model instead
  --out <folder>   Where to save, instead of the current folder
  --json           Print the list as JSON, with all details
  --help           Show this help
  --version        Show the version"""


def get(path):
    request = Request(f"{SITE}/{path}", headers={"User-Agent": f"rilaq/{__version__}"})
    try:
        with urlopen(request, timeout=30) as response:
            while chunk := response.read(65536):
                yield chunk
            # Reading in chunks does not notice when the connection ends too early.
            if response.length:
                raise HTTPException
    except HTTPError as error:
        raise ValueError(f"rilaq.com answered with status {error.code} for {path}.")
    except (OSError, HTTPException) as error:
        timeout = isinstance(getattr(error, "reason", error), TimeoutError)
        raise ValueError(f"The connection to rilaq.com {'timed out' if timeout else 'failed'}.")


def words(text):
    return re.findall("[a-z]+|[0-9]+", text.lower())


def search(models, text):
    """A match begins with a word, so "ump" does not find "pump", and "ak47" finds "AK-47"."""
    query = "".join(words(text))
    matches = []
    for model in models:
        parts = words("{name} {title} {category}s".format(**model))
        if any("".join(parts[i:]).startswith(query) for i in range(len(parts))):
            matches.append(model)
    return matches


def table(models):
    rows = [(m["name"], m["title"], m["category"], f"{m['bytes'] / 1e6:.1f} MB") for m in models]
    widths = [max(map(len, column)) for column in zip(*rows)]
    return "\n".join("  ".join(map(str.ljust, row, widths)).rstrip() for row in rows)


def find(models, name):
    for model in models:
        if model["name"] == name.lower():
            return model
    similar = ", ".join(model["name"] for model in search(models, name))
    hint = f"Did you mean {similar}?" if similar else 'See all names with "rilaq list".'
    raise ValueError(f'No model called "{name}". {hint}')


def download(model, extension, folder):
    name = model["name"]
    file = folder / f"{name}.{extension}"
    if file.exists():
        return print(f"{file} is already there.")

    # Two downloads of the same model must not share a file.
    part = Path(f"{file}.{os.getpid()}.part")
    progress = extension == "glb" and sys.stderr.isatty()
    try:
        with part.open("wb") as output:
            for chunk in get(f"models/{name}/v{model['version']}.{extension}"):
                output.write(chunk)
                if progress:
                    percent = output.tell() * 100 // model["bytes"]
                    print(f"\rDownloading {file.name}  {percent}%", end="", file=sys.stderr)
            if extension == "glb" and output.tell() != model["bytes"]:
                raise ValueError(f"The download of {file.name} was incomplete.")
        part.replace(file)
    finally:
        if progress:
            print(file=sys.stderr)
        part.unlink(missing_ok=True)
    print(f"Saved {file}.")


def run():
    options, args = gnu_getopt(sys.argv[1:], "", ["image", "out=", "json", "help", "version"])
    options = dict(options)
    if "--version" in options:
        return print(__version__)
    if "--help" in options or not args:
        return print(HELP)
    command, *names = args
    if command not in ("list", "download"):
        raise ValueError(f'Unknown command "{command}". See "rilaq --help".')
    if command == "download" and not names:
        raise ValueError('Which model? See "rilaq list".')

    models = json.loads(b"".join(get("models.json")))
    if command == "list":
        matches = search(models, " ".join(names))
        if "--json" in options:
            return print(json.dumps(matches, indent=2, ensure_ascii=False))
        return print(table(matches) or "No model matches.")

    selected = {name.lower(): find(models, name) for name in names}
    folder = Path(options.get("--out", "."))
    folder.mkdir(parents=True, exist_ok=True)
    for model in selected.values():
        download(model, "jpg" if "--image" in options else "glb", folder)
    print("Free to use in your games. Don't share or sell the models themselves: https://rilaq.com/license")


def main():
    # Windows uses an older encoding when the output goes into a file or another program.
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        run()
    except KeyboardInterrupt:
        sys.exit("Canceled.")
    except OSError as error:
        sys.exit(f"Could not save the file. {error}")
    except (GetoptError, ValueError) as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
