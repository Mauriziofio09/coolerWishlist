# Wishlist

A personal wishlist that tracks prices. One user, one password.

Angular frontend, Express + SQLite backend, one container.

## Settings

Copy `.env.example` to `.env` and fill it in.

| Variable | Required | Meaning |
| --- | --- | --- |
| `APP_PASSWORD` | yes | The login password. Changing it logs out all devices. |
| `SESSION_SECRET` | yes | Signs the login cookie. Generate with `openssl rand -hex 32`. |
| `COOKIE_SECURE` | no | `true` (default) needs HTTPS. Use `false` for `http://localhost`. |
| `HOST_PORT` | no | Docker only: port on the server for the reverse proxy. Default `3090`. |
| `CHECK_SCHEDULE` | no | When to check all prices, as a cron expression in Zurich time. Default `0 */6 * * *` (every 6 hours). |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | for push | Keys for push notifications, see [Notifications](#notifications). |
| `VAPID_SUBJECT` | for push | The app's address, e.g. `https://wishlist.battle-isle.app`. Push services can use it to contact you. |
| `PLAYWRIGHT` | no | `true` also tries a headless browser, see [Shops](#shops). Default `false`. |

## Shops

Paste a link and the app reads title, image, price and stock from the page. Tested with plain
requests in December 2026, from a home connection in Switzerland:

| Shop | Works | |
| --- | --- | --- |
| Apple (CH) | yes | Doesn't say if something is in stock. |
| Brack | yes | From the Hetzner server, it drops the connection. |
| Amazon.de | yes | Prices in EUR. No price if Amazon itself shows no main offer. |
| Galaxus, Digitec | no | Refuse the request (error 403) or ask for a captcha. |
| Interdiscount | no | Refuses the request (error 403). |
| Zalando | no | Refuses the request (error 403). |

For shops that refuse, use the **bookmark button** (under Settings). On a product page you have open, it
fills in the form with the details your browser already loaded. You can also add items by hand.

Other shops often work too, if their pages
contain schema.org or Open Graph data. Shops may treat a server differently than a home connection,
so check a link from where the app runs:

```sh
docker compose exec app npm run --silent scrape -- "https://..."   # on the server
cd server && npm run --silent scrape -- "https://..."              # local
```

`PLAYWRIGHT=true` adds a headless browser for pages that need JavaScript. It doesn't disguise itself
or solve captchas, so it may well be refused too. With Docker, rebuild after changing it. Locally,
run `npx playwright-core install --only-shell chromium` in `server/` once.

To support another shop, add a file in `server/src/scraper/shops/`, list it in `index.ts` there, and
save a page in `scraper/fixtures/` for a test.

## Notifications

Push notifications need a key pair. Create it once and copy both keys to `.env`:

```sh
cd server && npm run --silent vapid-keys                          # local
docker compose run --rm app npm run --silent vapid-keys           # on the server
```

Restart the app, then turn notifications on under Settings on each device. If you change the keys
later, turn them off and on again.

On an iPhone, this only works in the installed app: open the site in Safari, tap Share, then "Add to
Home Screen". It needs HTTPS, so it can't be tested from the phone against a local server.

## Run locally

Needs Node 26. Set `COOKIE_SECURE=false` in `.env`, then use two terminals:

```sh
cd server && npm install && npm run dev
```

```sh
cd client && npm install && npm start
```

Open <http://localhost:4200>. The database is created in `data/`.

Server checks: `npm test` and `npm run typecheck` in `server/`.

## Run with Docker

```sh
docker compose up -d --build
docker compose ps        # should say "healthy"
```

The app is on <http://localhost:3090>.

## Deploy behind a reverse proxy

On the server, clone the repository, create `.env` (with `COOKIE_SECURE=true`) and start it with
Docker as above. The app only listens on `127.0.0.1:3090`, so it doesn't touch ports 80 and 443.
Then point the proxy to it.

Caddy:

```
wishlist.battle-isle.app {
    reverse_proxy 127.0.0.1:3090
}
```

nginx (inside the HTTPS `server` block for the subdomain):

```nginx
location / {
    proxy_pass http://127.0.0.1:3090;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    client_max_body_size 10m;  # image uploads
    proxy_read_timeout 120s;   # slow shops
}
```

`X-Forwarded-For` matters: the login limit counts tries per IP address.

If the proxy itself runs in Docker, it can't reach `127.0.0.1` on the host. Put both containers on
a shared Docker network and point the proxy to `app:3090` instead.

To update: `git pull && docker compose up -d --build`. Database migrations run on startup.

## Back up

Don't copy `wishlist.db` directly while the app is running, because recent changes may still be in
a separate file. This makes a safe copy and prints its path:

```sh
docker compose exec app npm run --silent backup
docker compose cp app:/data/backups ./backups
docker compose cp app:/data/images ./images
```

To restore a copy:

```sh
docker compose stop app
docker compose run --rm --no-deps -v ./backups:/restore:ro app \
  sh -c 'rm -f /data/wishlist.db-wal /data/wishlist.db-shm && cp /restore/<file>.db /data/wishlist.db'
docker compose start app
```
