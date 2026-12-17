<!-- Bản tóm tắt cho người xem lần đầu; nội dung chi tiết và lịch sử kiểm thử nằm ở docs/project-details.md. -->
# StockFlow Tech

**A multi-warehouse electronics store with a customer storefront and an operations portal, built with Java 17 and Spring Boot.**

[![Java CI](https://github.com/huyniu/StockFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/huyniu/StockFlow/actions/workflows/ci.yml)

**Live demo:** [stockflow-tbsw.onrender.com](https://stockflow-tbsw.onrender.com/#shop) · **API docs:** [Swagger UI](https://stockflow-tbsw.onrender.com/swagger-ui.html)

> Hosted on Render's free tier. If the server has been idle, the first request can take a few minutes while it starts.

Customers browse phones, laptops and accessories, choose a serving branch, pay by VNPay (sandbox) or cash on delivery, and track their orders. Warehouse staff and managers pack, ship and return orders, receive stock and read reports, each limited to the warehouses they are assigned to.

The focus is **transactional correctness**: concurrent buyers cannot oversell stock, a retried checkout never creates a second order, and every stock change leaves an audit record that cannot be edited.

![Storefront home with category menu, product showcase and bestsellers](docs/images/storefront-home.png)

| Product page | Mobile |
| --- | --- |
| ![Product page with gallery, live price and per-branch availability](docs/images/product-detail.png) | <img src="docs/images/storefront-mobile.png" alt="Storefront on a phone" width="260"> |

**Operations portal** (screenshots from the [local demo](#run-locally-in-one-command-no-docker) with sample data):

![Order queue with status tabs, order detail, progress bar and delivery details](docs/images/portal-orders.png)

| Warehouses & store addresses | Reports |
| --- | --- |
| ![Warehouse directory: internal warehouse address next to the customer-facing store](docs/images/portal-branches.png) | ![Business reports: order status totals and revenue](docs/images/portal-reports.png) |

## Engineering highlights

### No overselling under concurrency
Stock is reserved with one atomic conditional update, so the database checks and decrements in the same statement:

```sql
UPDATE inventories
SET available_quantity = available_quantity - :quantity,
    reserved_quantity  = reserved_quantity  + :quantity
WHERE id = :inventoryId
  AND available_quantity >= :quantity;   -- 0 rows updated → 409 Conflict
```

All items of an order are reserved in one transaction, in ascending inventory-ID order to avoid deadlocks. Tests start **24 concurrent buyers for 5 units** (H2) and **8 concurrent orders against real PostgreSQL**, and check that exactly the right number succeed and stock never goes negative.

### Idempotent checkout
Checkout accepts an `Idempotency-Key` header. Retrying the same request returns the original order; reusing the key with a different payload returns `409`. The key is stored in the same transaction as the order, so **12 concurrent retries with one key produce exactly one order** (PostgreSQL integration test).

### Immutable audit ledger
Every receipt, reservation, release, dispatch and restock writes an `inventory_movements` row with the actor and the balance before and after. A **PostgreSQL trigger rejects `UPDATE` and `DELETE`** on that table, including direct SQL. Corrections are new movements, never rewrites.

### Warehouse-scoped authorization
JWT authentication plus role checks (`CUSTOMER`, `WAREHOUSE_STAFF`, `MANAGER`, `ADMIN`). Staff see only the warehouses they are assigned to. The scope is applied inside the SQL query **before pagination and counting**, so totals never leak other warehouses' data. Account status is reloaded on every request, so a disabled account loses access immediately.

### Measured SQL optimization
Indexes were chosen from `EXPLAIN (ANALYZE, BUFFERS)` on **100,000 orders / 500,000 order items**:

| Query | Before | After | Speed-up |
| --- | ---: | ---: | ---: |
| Top products | 25.5 ms | 4.5 ms | 5.7× |
| Revenue | 0.95 ms | 0.28 ms | 3.4× |

Full plans and reproduction steps: [SQL optimization report](docs/sql-optimization-report.md).

## Features

**Storefront (customers)**
- Catalog with multi-level categories, brands, price filters, search suggestions, and one card per model with version and color choices
- Per-branch availability, cart, checkout with delivery details and GHN shipping fee
- VNPay sandbox payment with signed IPN, or cash on delivery; order tracking and returns
- Email OTP registration, Google sign-in, profile and saved addresses, wishlist and reviews
- Store map, AI shopping assistant (Gemini) with rate limiting

**Operations portal (staff, managers, admins)**
- Order queue by status and warehouse: pack → ship (GHN or manual tracking code) → deliver → return
- Stock receipts, inventory by warehouse, read-only audit ledger
- Revenue, top products, low-stock and order-status reports
- Catalog, category, brand and account management; warehouse and store-address directory

## Tech stack

| Area | Technology |
| --- | --- |
| Backend | Java 17, Spring Boot 3.4, Spring Security (JWT, BCrypt), Spring Data JPA, Spring JDBC |
| Database | PostgreSQL, Flyway (35 migrations), Hibernate schema validation |
| Integrations | VNPay sandbox, GHN shipping API, Google Identity Services, Gemini API, Brevo / SMTP email |
| API docs | SpringDoc OpenAPI, Swagger UI |
| Frontend | HTML, CSS and vanilla JavaScript modules served by Spring Boot (no build step) |
| Testing | JUnit 5, MockMvc, H2, Testcontainers PostgreSQL 17 — 890+ tests |
| Delivery | Docker, Docker Compose, GitHub Actions CI, Render |

## Architecture

A modular monolith: controllers handle HTTP and role checks, services own transactions and business rules, repositories handle persistence.

```mermaid
flowchart LR
    Storefront["Customer storefront"] --> Security["Spring Security · JWT"]
    Portal["Operations portal"] --> Security
    Client["Swagger UI / API client"] --> Security
    Security --> API["REST controllers"]
    API --> Services["Auth · Catalog · Warehouse · Inventory<br/>Order · Payment · Shipping · Report"]
    Services --> Persistence["JPA repositories · JDBC queries"]
    Persistence --> DB[("PostgreSQL")]
    Flyway["Flyway migrations"] --> DB
    Scheduler["Reservation-expiry scheduler"] --> Services
    Services --> External["VNPay · GHN · Gemini · Email"]
```

Packages under `src/main/java/com/stockflow/` follow the business modules: `auth`, `catalog`, `inventory`, `order`, `payment`, `shipping`, `report`, `warehouse`, `user`, `ai`.

## Run locally in one command (no Docker)

Only Java 17 is needed. The app starts with an in-memory H2 database, the demo catalog and stock, and local-only operator accounts. Data resets on every restart.

```bash
./mvnw spring-boot:test-run -Dspring-boot.run.main-class=com.stockflow.LocalDemoApplication
```

Windows PowerShell: `.\mvnw.cmd spring-boot:test-run "-Dspring-boot.run.main-class=com.stockflow.LocalDemoApplication"`

Open http://localhost:8090/ and sign in with:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@demo.local` | `Demo@12345` |
| Manager | `manager@demo.local` | `Demo@12345` |
| Warehouse staff (Hanoi) | `staff@demo.local` | `Demo@12345` |
| Customer | `customer@stockflow.com` | `Customer@123` |

The operator accounts exist only in this local mode (defined in `src/test`, never packaged into the deployed JAR).

## Run with PostgreSQL (Docker Compose)

Requires Docker with Compose.

```bash
cp .env.example .env
# Set JWT_SECRET in .env to a random value of at least 32 characters
docker compose up --build
```

- Storefront and portal: http://localhost:8080/
- Swagger UI: http://localhost:8080/swagger-ui.html

Payment, shipping, email and AI keys are optional for local runs; without them the app uses placeholders or fallbacks. See [.env.example](.env.example) for every variable.

## Tests

```bash
./mvnw test                          # H2 integration suite
./mvnw -Ppostgres-tests verify       # PostgreSQL 17 via Testcontainers (needs Docker)
```

CI runs both suites on every push, then packages the JAR.

## Documentation

- [Documentation index](docs/README.md): every design and verification note, grouped by topic
- [Project details](docs/project-details.md): full feature notes, data model, API walkthrough, endpoint permissions and verification history
- [SQL optimization report](docs/sql-optimization-report.md)
- [Roadmap and product audit](docs/storefront-roadmap.md) · [Development plan (Vietnamese)](HUONG_PHAT_TRIEN.md)
- Integrations: [VNPay sandbox](docs/vnpay-sandbox.md), [GHN](docs/ghn-sandbox.md), [email delivery on Render](docs/email-delivery-render.md), [AI assistant](docs/chatbot.md)
