PHP + MySQL backend

This backend mirrors the site API using a PHP router and MySQL.

Run it with PHP's built-in server from the project root:

```bash
php -S localhost:3000 -t project/public project/backend-php/router.php
```

The router serves storefront files from `project/public/`, design assets from `project/assets/`, and API requests from `/api/*`.

XAMPP / Apache notes:
- Place the `project` folder inside your Apache web root.
- Open the app from `public/` and keep `public/.htaccess` enabled so `/api/*` rewrites to the PHP router.
- Import `project/backend-php/tireshop-xampp.sql` into phpMyAdmin, or let the PHP router create the database automatically if your MySQL user has permission.

Auth notes:
- To seed an admin account on first database initialization, set `TIRESHOP_ADMIN_EMAIL` and `TIRESHOP_ADMIN_PASSWORD` before starting PHP.
- Set both variables together; if neither is set, the router creates no admin account.
- Existing admin records are not changed. Keep the environment values out of source control.

Endpoints:
- `GET /api/products`
- `GET /api/products/{id}`
- `POST /api/orders`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Notes:
- The PHP router creates the `tireshop` MySQL database automatically if permissions allow.
