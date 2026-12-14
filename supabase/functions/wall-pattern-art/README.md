# Wall pattern asset uploads

`wall-pattern-art` accepts one optimized WebP image from a signed-in GM and publishes it to the existing GitHub Pages artwork host. Scene data should store only the returned URL; it must not store the uploaded bytes or a data URL.

## Request and response

- `POST /functions/v1/wall-pattern-art`
- Headers: `apikey: <public Supabase key>`, `Content-Type: image/webp`, `x-room-ticket: <GM ticket>`
- Body: raw WebP bytes, at most 2 MiB
- Success: `{ "url": "https://businessjdweaver-wq.github.io/acqinc/battlemap/art/wall-patterns/<sha256>.webp" }`

The endpoint checks the ticket with the existing `public.battlemap_room_can_upload_art(ticket uuid)` RPC. It validates WebP structure and dimensions (each side at most 2048 px, at most 4,194,304 total pixels), hashes the bytes, and checks the digest-named GitHub Contents path before creating it. Repeated uploads of the same bytes return the same URL. GitHub Pages serves the published artwork publicly with image MIME and browser caching, so players can load the URL without a room ticket.

The function reuses the existing `BATTLEMAP_GITHUB_CONTENTS_TOKEN` secret and does not store artwork in Supabase Storage. The token must be able to create files in `businessjdweaver-wq/acqinc` on `main`; `SUPABASE_URL` and `SUPABASE_ANON_KEY` are the existing Edge Function environment values.

## Deployment

Deploy with JWT verification disabled, matching the existing `standee-art` endpoint. The function performs GM-ticket authorization itself:

```sh
supabase functions deploy --no-verify-jwt wall-pattern-art --project-ref burtvenqfzextswpjziw
```

The already-configured `BATTLEMAP_GITHUB_CONTENTS_TOKEN` secret is reused; no additional secret is needed. Uploads cannot succeed until this function is deployed and the GitHub Pages build publishes files created by it.

## Local smoke checks

Start the function without gateway JWT verification, then send a valid optimized WebP from a GM session:

```sh
supabase functions serve --no-verify-jwt wall-pattern-art
curl -i http://127.0.0.1:54321/functions/v1/wall-pattern-art \
  -H "apikey: $SUPABASE_ANON_KEY" \
  -H "Origin: https://businessjdweaver-wq.github.io" \
  -H "x-room-ticket: $GM_ROOM_TICKET" \
  -H "Content-Type: image/webp" \
  --data-binary @pattern.webp
```

The response URL should eventually return `200` with `Content-Type: image/webp` from GitHub Pages. Also check that a non-GM or expired ticket gets `403`, a non-WebP MIME gets `415`, malformed WebP gets `422`, and an upload over 2 MiB gets `413`. Do not test publication against the production repo from a local function; that writes to the live `main` branch.

Run the mocked handler tests without network access:

```sh
deno test --allow-env=SUPABASE_URL,SUPABASE_ANON_KEY,BATTLEMAP_GITHUB_CONTENTS_TOKEN supabase/functions/wall-pattern-art/index_test.ts
```
