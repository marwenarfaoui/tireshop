Car Tires E-Commerce — Project skeleton

Frontend: Plain HTML/CSS (no Bootstrap)
Backend target: PHP + MySQL

Current state:
- The project now uses PHP + MySQL for the backend.
- The backend router lives in `project/backend-php/` and mirrors the same API.
- A login/register page is available in `project/public/login.html`.
- Configure `TIRESHOP_ADMIN_EMAIL` and `TIRESHOP_ADMIN_PASSWORD` to seed an admin account on first database initialization. Keep these values out of source control.

Run the PHP backend with:

```bash
php -S localhost:3000 -t project/public project/backend-php/router.php
```

The router serves the storefront pages and styles from `project/public/`, the design images from `project/assets/`, and API requests from `/api/*`.

If you are using XAMPP/Apache, place the project inside your web root and keep `project/public/.htaccess` enabled so API requests route correctly.

Next steps:
- Add exported design assets into `project/assets/`
- Flesh out `public/index.html` from the design image
- Keep refining the frontend and admin panel
