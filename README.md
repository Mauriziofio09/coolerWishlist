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
}
```

`X-Forwarded-For` matters: the login limit counts tries per IP address.

If the proxy itself runs in Docker, it can't reach `127.0.0.1` on the host. Put both containers on
a shared Docker network and point the proxy to `app:3090` instead.

To update: `git pull && docker compose up -d --build`. Database migrations run on startup.

## Back up the database

Don't copy `wishlist.db` directly while the app is running, because recent changes may still be in
a separate file. This makes a safe copy and prints its path:

```sh
docker compose exec app npm run --silent backup
docker compose cp app:/data/backups ./backups
```

To restore a copy:

```sh
docker compose stop app
docker compose run --rm --no-deps -v ./backups:/restore:ro app \
  sh -c 'rm -f /data/wishlist.db-wal /data/wishlist.db-shm && cp /restore/<file>.db /data/wishlist.db'
docker compose start app
```
