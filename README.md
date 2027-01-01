# WorkHive

WorkHive is a multi-tenant project management app. Each organisation has its own users, teams, projects, tasks and billing. A workspace administrator can register an organisation and create accounts for the rest of the team.

[Local setup](#local-setup) · [First workspace](#first-workspace) · [Billing](#billing) · [Tests](#tests) · [Troubleshooting](#troubleshooting)

## Local setup

Use **Node.js 22 or 24**, npm, **MySQL 8 or later** with the MySQL command-line client, and Python 3 for the local static server. The web pages load browser libraries from CDNs. Run the commands from the repository root unless a step changes directories.

### 1. Get the code and dependencies

```sh
git clone https://github.com/PaariKarthikeyan/WorkHive-multi-tenant-saas-project-management-platform.git WorkHive
cd WorkHive
npm --prefix backend ci
```

If you already have a checkout, start with the dependency installation command.

### 2. Create a fresh database

Start MySQL. Create an empty database with an account that can provision tables, foreign keys, triggers and stored procedures. The following commands prompt for the MySQL password.

```sh
mysql -u root -p -e "CREATE DATABASE saas_pm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
cd database
mysql -u root -p saas_pm --execute="source install.sql"
mysql -u root -p saas_pm -e "SHOW TABLES; SELECT name FROM roles; SHOW TRIGGERS;"
cd ..
```

Run the installer **from the database directory** so the MySQL client can resolve nested files. [install.sql](database/install.sql) loads the [tables](database/schema.sql), [three application roles](database/seed.sql) and [procedures and triggers](database/saas_pm_triggers.sql) in order. A fresh installation has zero accounts. Registration creates the first workspace.

### 3. Configure the API

Create `backend/.env`. Use a local MySQL user with access to the application database. Replace the example username, password and secret below. Generate a signing secret with the command below and paste its output into `JWT_SECRET`.

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

```dotenv
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_NAME=saas_pm
DB_USER=your_mysql_user
DB_PASSWORD=your_mysql_password
JWT_SECRET=your_generated_secret
JWT_EXPIRES_IN=7d
```

Keep the environment file private. The [optional integrations](#optional-integrations) use additional variables. You can start with a Free account and leave two-step verification off until email is configured.

### 4. Start both servers

In the first terminal, run the API.

```sh
cd backend
npm start
```

Open [the health endpoint](http://localhost:3000/api/health) and check for `"success": true`. For automatic restarts during development use `npm run dev` inside `backend`.

In a second terminal, run the static server from the repository root.

```sh
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

On Windows, use `py` if the Python launcher is installed. Open [the landing page](http://localhost:5500/landing.html). The HTML pages use `http://localhost:3000` for the API and the backend allows the local frontend origin on port 5500.

## First workspace

1. [Register](http://localhost:5500/register.html) with an organisation name, your work email, a different recovery email, a phone number and a password. Select **Free** to start immediately.
2. [Sign in](http://localhost:5500/login.html) with the work email. If you enabled two-step login, enter the code sent to your recovery email. The app opens the dashboard for your role.
3. As admin, create a manager and an employee. Give each person their own login. Create a team, choose its manager and add the employee.
4. Create a project for that team. The manager can now create and assign a task. The employee can update its status, ask the manager a question and use team chat.
5. Use the [profile page](http://localhost:5500/shared/profile.html) to edit your account, configure recovery, change your password or sign out of other sessions.

| Role | Main actions | Local page |
| --- | --- | --- |
| Admin | Manage users, teams, projects, attendance and billing | [Admin dashboard](http://localhost:5500/admin/dashboard.html) |
| Manager | Assign work, answer employee questions and view team attendance | [Manager dashboard](http://localhost:5500/manager/dashboard.html) |
| Employee | Update assigned tasks, track attendance and use team chat | [Employee dashboard](http://localhost:5500/employee/dashboard.html) |

### Platform owner

The [owner page](http://localhost:5500/owner.html) shows data across organisations. To enable it, set `PLATFORM_OWNER_USER_ID` to the numeric user ID of a trusted, active administrator in `backend/.env`, restart the backend, sign in as that administrator and open the owner page. Leaving this variable unset disables access.

## Billing

Prices are in Indian rupees per workspace. [Backend prices](backend/prices.js) and [plan limits](backend/middleware/planLimits.js) define the available options.

| Plan | Monthly | Annual | Lifetime | Users | Projects |
| --- | ---: | ---: | ---: | ---: | ---: |
| Free | ₹0 | ₹0 | ₹0 | 3 | 5 |
| Pro | ₹299 | ₹2,999 | ₹4,999 | 20 | 50 |
| Ultra | ₹499 | ₹5,099 | ₹14,999 | 100 | 200 |
| Enterprise | ₹999 | ₹10,099 | ₹23,999 | Unlimited | Unlimited |

A paid signup creates a Free workspace and a pending invoice for the selected plan and cycle. Sign in as the administrator, open **Subscription** → **Billing History** and select **Pay Now**. Stripe hosts checkout. After the server verifies the payment, refresh Subscription to see the new coverage dates. An existing plan remains in effect while an upgrade awaits payment.

The scheduled job checks for due invoices daily. Annual plans renew at the end of the year of coverage. Lifetime plans have no renewal date. If coverage expires, administrators can still view invoices and renew. Managers and employees regain access after renewal.

## Optional integrations

| Feature | Settings in `backend/.env` | Setup |
| --- | --- | --- |
| Verification email | `EMAIL_USER`, `EMAIL_PASS` | Use a Gmail address and app password. Two-step login sends a six-digit code to the secondary email. |
| SMS password recovery | `SMS_GATEWAY_URL`, `SMS_GATEWAY_TOKEN` | The HTTPS gateway must accept a bearer token and a JSON POST with `to` and `message`. A 2xx response confirms acceptance. |
| Stripe Checkout | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL` | Use test keys for development and set `FRONTEND_URL=http://localhost:5500/`. |

For Stripe, configure the backend endpoint `/api/payments/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. For local testing, forward those events to `http://localhost:3000/api/payments/webhook` and use the corresponding signing secret. The server checks the signature, workspace, session, amount, currency and payment status. [Stripe Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment) and [webhook signatures](https://docs.stripe.com/webhooks/signature) describe the provider setup.

## Tests

Run the [regression suite](backend/test) with a local MySQL account that can create and drop temporary databases, install routines and triggers, and access its test tables.

```sh
npm --prefix backend test
```

Run the tests on a development server using the MySQL connection settings in `backend/.env`. Each integration test file creates its own randomly named database, runs against an ephemeral HTTP server, and removes the test database on completion. The tests use local substitutes for delivery and checkout, plus signed Stripe event fixtures. They exercise SQL, HTTP routes, form logic and script parsing. To run a single test from the repository root, use its issue number.

```sh
node --test backend/test/13.test.js
node --test backend/test/account.test.js
```

## Upgrading an existing installation

Back up the database and rehearse the upgrade on a copy. The following sequence assumes the earlier per-table export with the original users, tenants and billing tables. Check which changes have already been applied. Apply each outstanding migration once from the `database` folder, then reload the triggers and restart the backend with the new dependencies.

```sql
USE saas_pm;
SOURCE migrations/012_billing.sql;
SOURCE migrations/013_checkout.sql;
SOURCE migrations/018_sessions.sql;
-- Pause project and task writes until the triggers have been reloaded.
SOURCE migrations/019_recalculate_analytics.sql;
SOURCE migrations/020_verified_invoice_plans.sql;
SOURCE saas_pm_triggers.sql;
```

For databases created with older standalone schema or demo scripts, compare the existing columns against [schema.sql](database/schema.sql) and its table definitions before migrating. Review legacy pending invoices and existing paid coverage dates, since older invoices may lack the plan and billing cycle needed for verified checkout.

### Recovering missing invoice plans

Migration 020 lists pending invoices that need review. With no verified records supplied, it only reports those invoices. Check the original invoice or an itemised checkout record for the requested plan and billing cycle. A workspace can request a plan change before payment, and migration 012 assigns a default monthly cycle to old invoices. A current subscription or a price match alone cannot establish the requested plan.

For verified invoices, set the following variable in the same MySQL session and run 020 again from the database folder. Replace the sample values with your own verified details. Use one object per invoice and provide the total as a string with two decimal places.

```sql
SET @verified_invoice_plans = JSON_ARRAY(
  JSON_OBJECT('id', 123, 'tenant_id', 45, 'billing_period', '2026-05',
              'billing_cycle', 'monthly', 'total_due', '299.00', 'plan', 'pro')
);
-- Run the SOURCE command for migration 020 from the upgrade block above.
```

The migration fills a missing plan only when a single record matches the pending invoice, tenant, period, cycle and amount. It skips invoices with a checkout ID and clears the session variable after use. Review any rows returned by the final query. Pending invoices with a missing plan require verification before checkout.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| API fails during startup | Verify the MySQL service, port, database name and credentials. Start Node from the backend directory so it finds `.env`. |
| Registration or project creation fails after installation | Check the installer output, the three rows in `roles`, and the `sp_create_project` and `sp_create_task` procedures. |
| A page cannot reach the API | Check the health endpoint, then open the frontend on port 5500 and verify the API origin in the browser's network panel. |
| A code never arrives | Check the configured recovery address, Gmail app password or gateway acceptance. Request a fresh code and use it for the same action within ten minutes. |
| Owner access returns 403 | Confirm the signed-in user matches the configured owner ID and has an active admin role. |
| Checkout is unavailable or an invoice stays pending | Check all three Stripe settings, the webhook secret and the provider's delivery log. Open Subscription to review the invoice. |

## Maintainer

Paari Karthikeyan
