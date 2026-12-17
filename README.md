# IoT Dashboard API

Maintained by [Aditya Jain](https://github.com/Aditya01017). This repository is the Node.js API for the [IoT Dashboard frontend](https://github.com/Aditya01017/iot-dashboard-frontend).

The API provides account authentication, device management, historical sensor readings, alert rules, MQTT ingestion, and authenticated Socket.IO updates. It is a portfolio and local development project; the included anonymous MQTT broker configuration is bound to localhost and is not suitable for deployment.

## Architecture

```mermaid
flowchart TD
  Sensors[Devices or simulator] --> Broker[Mosquitto]
  Broker -->|MQTT| Worker[Node.js subscriber]
  Worker -->|Readings and status| DB[(MongoDB)]
  Worker --> Rules[Alert engine]
  Rules --> DB
  Worker -->|Socket.IO events| UI[React dashboard]
  UI -->|History and management| API[Express API]
  API --> DB
```

The subscriber maps serial numbers to device IDs, persists readings and evaluates alert rules. History queries use device and timestamp indexes. A TTL index expires old readings after roughly 30 days. Live updates are broadcast to connected clients. Room subscriptions do not filter those broadcasts.

## Stack

- Node.js 20.19+, Express, MongoDB, and Mongoose
- JWT access and refresh tokens; bcrypt password hashing
- MQTT device ingestion and Socket.IO updates
- Optional SMTP password reset; alert email delivery is a logged demo stub

## Local setup

1. Install Node.js 20.19+, MongoDB, and Mosquitto.
2. Install packages and create a local environment file:

   ```bash
   npm ci
   cp .env.example .env
   ```

3. Set `JWT_SECRET` to a unique random value with at least 32 characters. Configure SMTP settings if password reset email should be enabled. Keep `.env` private.
4. Start MongoDB, then start the local-only Mosquitto broker in another terminal:

   ```bash
   mosquitto -c mosquitto.conf -v
   ```

5. Add sample data (45 devices and 24 hours of readings for each sensor type) and start the API:

   ```bash
   npm run seed:devices
   npm run seed:sensors
   npm run dev
   ```

6. Start the device simulator in another terminal with `node simulator.js`.

The API defaults to `http://localhost:5001`. Set `CORS_ORIGINS` to a comma-separated list of exact trusted frontend origins outside local development. The MQTT client validates payload shapes and sensor ranges; when using `mqtts://`, normal certificate verification remains enabled.

## Accounts and permissions

Registration creates a viewer account. To grant an account admin access, register it first and run this operator-only command from the backend folder:

```bash
npm run promote-admin -- admin@example.com
```

Only admins can create, edit, or remove devices and alert rules. All API routes except register, login, password reset, and refresh require an access token. Socket.IO also requires an active access token.

## API overview

Base URL: `http://localhost:5001/api`

- `/auth`: register, sign in, sign out, refresh, profile, and password reset
- `/devices`: list, read, create, update, remove, and summarize devices
- `/sensors`: latest readings, history, aggregation, and CSV export
- `/alerts`: alert history and admin-managed alert rules

Devices publish JSON to `iot/devices/<serialNumber>/sensors`, for example:

```json
{"temperature":72.5,"humidity":45,"pressure":1012,"motion":0,"light":450}
```

Five sensor types are supported: temperature, humidity, pressure, motion and light. They are listed once in `src/config/sensors.js` (unit and valid range); the frontend list is in `src/constants/sensors.js`.

Use production-grade MQTT authentication and TLS, a managed MongoDB deployment, HTTPS, and real alert email delivery before exposing a deployment to users.
