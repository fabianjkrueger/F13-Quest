# 202611_f13_hackathon

## Layout

- `docs/` — reference material (e.g. the Espresso API spec).
- `scripts/` — exploration/testing scripts, not part of the app.
- `output/` — generated images (gitignored).

As the app takes shape, app code will move into its own directories; `scripts/` stays reserved for one-off exploration and testing.

## Setup

### 1. uv env

Install uv if you don't have it (`brew install uv`), then:

```sh
uv sync
```

This creates `.venv/` with the Python dependencies (PyYAML). The script runs Python through `uv run`, so you don't need to activate the env.

### 2. .env

```sh
cp .env.example .env
```

Fill in `ESPRESSO_API_KEY`.

### 3. Get an image

Put your prompt in `prompt.yaml`:

```yaml
prompt: |
  a red bicycle
```

Then run:

```sh
./scripts/generate_image.sh            # uses prompt.yaml
./scripts/generate_image.sh other.yaml # or another prompt file
```

Saves `output/<timestamp>.svg`, plus a copy of the prompt file as `output/<timestamp>.yaml`. Requires `curl`, `jq`, and `uv`.
