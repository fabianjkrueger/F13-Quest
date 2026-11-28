# 202611_f13_hackathon

## Layout

- `docs/` — reference material (e.g. the Espresso API spec).
- `scripts/` — exploration/testing scripts, not part of the app.
- `output/` — generated images (gitignored).

As the app takes shape, app code will move into its own directories; `scripts/` stays reserved for one-off exploration and testing.

## Setup

### 1. uv env

```sh
uv sync
source .venv/bin/activate
```

### 2. .env

```sh
cp .env.example .env
```

Fill in `ESPRESSO_API_KEY`.

### 3. Get an image

```sh
./scripts/generate_image.sh "a red bicycle"
```

Saves an SVG to `output/`. Requires `curl` and `jq`.
