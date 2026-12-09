# SnapVault

SnapVault is our App Dev project for renting camera gear. Customers can browse equipment, rent it, and print a receipt once the shop verifies their payment. Shops can manage inventory, check payments, and handle returns and deposits.

## Where to find things

| Folder or file | What's there |
| --- | --- |
| `public/index.html` | The customer and shop login page |
| `public/customer.html`, `public/dashboard.html`, `public/superadmin.html` | The customer portal, shop dashboard, and superadmin panel |
| `public/app.jsx`, `public/pages.jsx`, `public/shared.jsx`, `public/styles.css` | The React pages, shared components, and styles |
| `public/*.php` | The PHP endpoints for accounts, inventory, rentals, payments, and receipts |
| `database/` | SQL migrations for payments and late fees |
| `archive/original-public/` | The older upload, kept for reference. Use the top level `public/` folder to run the app. |

## Run the demo locally

Start Apache and MySQL in XAMPP. If the project folder is named `snapvault` under `htdocs`, use these links:

- [Log in as a customer or shop](http://localhost/snapvault/public/)
- [Log in as a superadmin](http://localhost/snapvault/public/superadmin_login.html)

For a fresh setup, use the existing SnapVault database schema and configure your local `public/db_connect.php`. Run the [payment migration](database/payment_migration.sql) first, then the [late-fee migration](database/late_fee_migration.sql). Keep your database credentials local.

## How late fees work

The demo charges ₱100 for every 24 hours late, rounded up to the next full day. A rental returned 25 hours late would owe ₱200, up to the amount of the deposit.

To change the rate, set `SNAPVAULT_LATE_FEE_PHP` in the PHP environment to a whole number of pesos. Set it to `0` to turn off late fees. Payments and refunds are simulated.
