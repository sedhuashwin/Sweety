# Sweety | Blood Glucose Tracker

A small web application developed for the Kenpath Junior Full Stack Developer assignment. It lets a patient keep up to four glucose readings per day and review daily, month-to-date and previous-month summaries.

![Sweety dashboard](docs/02-dashboard.png)

## Stack

- React and CSS for the browser interface
- Node.js and Express for the REST API
- PostgreSQL for users and readings
- bcrypt password hashing and JWT-based sessions in HttpOnly cookies
- Node.js built-in test runner for unit and API integration tests

## Prerequisites

- Node.js 22 or later (with npm)
- PostgreSQL 14 or later, running locally
- Git

## 1. Install and configure

From the project root:

```bash
npm ci
```

Copy `.env.example` to `.env`. In Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

On macOS/Linux:

```bash
cp .env.example .env
```

Create two empty databases from pgAdmin's Query Tool connected to the default `postgres` database, or from psql (run each statement separately):

```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

Update `DATABASE_URL` and `TEST_DATABASE_URL` with your local PostgreSQL username, password, host and port. If the password has URL-reserved characters, URL-encode it.

Generate a random secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Paste the generated value into `JWT_SECRET` in `.env`. Never commit `.env`. The default API port is 4000 and the default timezone is Asia/Kolkata. Keep port 4000 when using the provided Vite proxy; if you change it, update the proxy target in `client/vite.config.js`.

## 2. Set up and seed the database

Set `DEMO_PASSWORD` in your local `.env` to a password of at least eight characters. Use a new password only for this demo.

```bash
npm run db:setup
npm run db:seed
```

The setup command creates the tables and constraints. Seeding creates this local demonstration account and sample readings for today, this month and last month:

- Email: `demo@sweety.example`
- Password: the value you set for `DEMO_PASSWORD`

The demo password is configured locally and never committed. Never run the seed script on a real patient database.

## 3. Run the server and client

In terminal 1:

```bash
npm run server
```

In terminal 2:

```bash
npm run client
```

Open [http://localhost:5173](http://localhost:5173). Register a new account or use the demo credentials. The development frontend proxies API calls to Express. Both run on the local computer.

Alternatively, build the client and serve everything through Express:

```bash
npm run build
npm run server
```

Open [http://localhost:4000](http://localhost:4000).

## 4. Run tests

```bash
npm test
```

The integration tests connect to the separate test database specified in `TEST_DATABASE_URL`. They create a uniquely named schema, run the API on an available local port and remove only their own test schema on completion. The tests use a fixed reference date for deterministic date-range checks.

The tests cover authentication, bcrypt hashing, validation, duplicate and concurrent requests, four-slot limits, account isolation, all reports, edit, delete, logout, leap years and month/year boundaries.

## API endpoints

All mutation requests use JSON. The browser sends the session cookie with requests.

| Method | Path | Purpose |
|---|---|---|
| POST | /api/auth/register | Create an account |
| POST | /api/auth/login | Authenticate, set session cookie |
| POST | /api/auth/logout | Clear browser session cookie |
| GET | /api/auth/session | Get the current user and today's date |
| GET | /api/readings | List only the signed-in user's readings; optional ?date=YYYY-MM-DD |
| POST | /api/readings | Add a reading |
| PUT | /api/readings/:id | Edit an owned reading |
| DELETE | /api/readings/:id | Delete an owned reading |
| GET | /api/reports?date=2026-10-15 | Retrieve all three reports for the selected date |

Example reading request:

```json
{
  "date": "2026-10-15",
  "slot": "after_lunch",
  "value": 132
}
```

The allowed slot identifiers are `morning`, `after_breakfast`, `after_lunch` and `after_dinner`.

## How it works

The user table stores a unique normalized email and a bcrypt password hash. A successful login creates an eight-hour signed JWT in an HttpOnly, SameSite=Strict cookie. Each protected request verifies the token and uses the authenticated user ID in its SQL queries. The client cannot choose a different user ID.

The readings table has a foreign key to the user, a date, one of four allowed slot identifiers and an integer value between 40 and 600. A unique constraint on (user_id, reading_date, slot) rejects duplicates even during concurrent requests. Since only four slot identifiers are allowed, more than four records for a patient on a given date cannot exist. The API also checks for existing slots and returns a clear error, including the four-reading limit when all slots are occupied. Editing uses the same rules while excluding the row being edited.

Report date windows are inclusive. A single database query reads records from the start of the previous month through the selected date. The report code groups the values by date range and calculates the minimum, maximum, mean and count. The browser displays the mean to one decimal place, including trailing zeroes.

Example for 15 October 2026:

| Report | Start | End |
|---|---|---|
| Daily | 15 Oct 2026 | 15 Oct 2026 |
| Month-to-date | 1 Oct 2026 | 15 Oct 2026 |
| Previous month | 1 Sep 2026 | 30 Sep 2026 |

An empty report displays a count of zero and unavailable statistics.

## Screenshots

All screenshots use synthetic demo data from the running application.

- [Login](docs/01-login.png)
- [Dashboard with reports](docs/02-dashboard.png)
- [Reading form validation](docs/03-validation.png)
- [Completed daily log](docs/04-completed-day.png)
- [Mobile view](docs/05-mobile.png)

## Notes

- The app assumes one configured patient timezone (Asia/Kolkata by default) for the future-date rule. It records dates and named time slots, without exact clock times.
- Whole-number glucose values are required. Readings are stored in mg/dl, with no unit conversion.
- A duplicate-slot error takes priority. When all four slots are filled, the error also mentions the maximum of four per day.
- The report named "Monthly" in the assignment means the entire previous calendar month. Averages are displayed to one decimal.
- This is a locally runnable fresher assignment, not a medical or production-ready patient system. It does not interpret glucose levels or provide treatment advice. Logout clears the cookie; adding server-side session revocation, login rate limiting, HTTPS deployment, per-user timezones and a more comprehensive browser test suite would be useful improvements.
- The implementation focuses on the required functionality. The optional chart, caching, background jobs, doctor role, Docker and pagination were deliberately omitted.
- AI assistance was used to build and test this project. Review the implementation and run the local demo before submitting so you can explain the design and limitations.

