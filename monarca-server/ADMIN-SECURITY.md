# Admin access

`/admin`, `/admin/`, `/admin/index.html`, and `/api/admin/*` require administrator authentication. The customer-facing `/api/v1/*` routes and Stripe webhook are outside this access check.

The admin page uses an eight-hour server session. The session cookie is HttpOnly, Secure by default, and SameSite Strict. Admin API writes require a CSRF token held in page memory. Login attempts are rate-limited after five consecutive failures from the same client address. Responses from admin APIs are marked no-store.

## Production environment

Before deploying this version, configure these environment variables for `monarca-server.service`:

- `MONARCA_ADMIN_PASSWORD` — a unique, strong administrator password. Keep it in a protected systemd environment file and out of Git, source files, shell history, and chat.
- `MONARCA_ADMIN_ORIGIN` — the exact origin serving the admin page. The default is `https://itsmonarca.com`. Use a comma-separated list only if the admin page is intentionally served from additional trusted origins.
- `MONARCA_ADMIN_COOKIE_SECURE` — leave the default `true` for HTTPS production. Set it to `false` only for local plain-HTTP development.

An unset admin password disables password login. The legacy `X-Product-Admin-Token` is accepted for API compatibility only while `MONARCA_ADMIN_PASSWORD` is unset. Once the password is configured, the legacy token no longer authenticates admin API requests.

The H2 web console is disabled. Database access should use a protected server-side administrative method.

## Suggested systemd setup

Create a separate root-owned environment file on the server, enter the password using a local editor, and restrict its permissions:

```sh
sudo install -m 600 /dev/null /etc/monarca-admin.env
sudoedit /etc/monarca-admin.env
```

Add the password assignment in that editor without sharing its value. Then add the environment file to the service:

```ini
[Service]
EnvironmentFile=/etc/monarca-admin.env
```

Apply the unit change and verify the service without printing its environment:

```sh
sudo systemctl daemon-reload
sudo systemctl restart monarca-server.service
sudo systemctl is-active monarca-server.service
```

After deployment, visit `/admin`, sign in, then verify anonymous requests to `/api/admin/dashboard` return `401` and public requests to `/api/v1/products` continue to work.
