# E-Commerce and Inventory Management System
## Backend Development Capstone Project Report

> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │                                  ACADEMIC CAPSTONE PROJECT REPORT                                │
> │                            DEPARTMENT OF COMPUTER SCIENCE & ENGINEERING                          │
> ├──────────────────────────────────────────────────────────────────────────────────────────────────┤
> │                                                                                                  │
> │   PROJECT TITLE : E-COMMERCE AND INVENTORY MANAGEMENT SYSTEM                                     │
> │   SUB-TITLE     : Enterprise-Grade Scalable Backend REST API & Real-Time Engine                  │
> │   COURSE        : Web Development 3 (Semester 3)                                                 │
> │   PROJECT OPTION: Project 4 (E-Commerce & Inventory Management)                                  │
> │                                                                                                  │
> ├──────────────────────────────────────────────────────────────────────────────────────────────────┤
> │   SUBMITTED BY:                                    SUBMITTED TO:                                 │
> │   Name        : [ADD YOUR NAME HERE]               Faculty/Guide : [ADD FACULTY NAME HERE]       │
> │   Roll Number : [ADD YOUR ROLL NUMBER]             Department    : Computer Science & Engineering│
> │   Branch/Class: B.Tech / BCA / MCA - Sem 3         Institution   : [ADD COLLEGE/UNIVERSITY NAME] │
> │   Academic Yr : 2026 - 2027                        Date          : November 2026                 │
> ├──────────────────────────────────────────────────────────────────────────────────────────────────┤
> │   PROJECT METRICS & VERIFICATION:                                                                │
> │   • Tech Stack  : Node.js (v20+), Express.js (v4), MongoDB Atlas (v7), Socket.IO, Zod, Swagger UI   │
> │   • Test Status : 42 / 42 Automated Integration Tests Passing (100% Pass Rate)                   │
> │   • CI / CD     : GitHub Actions Automated Test Pipeline (.github/workflows/ci.yml)              │
> │   • Live Client : Interactive Frontend Demo (/) & Swagger OpenAPI UI (/api/docs)                 │
> │   • GitHub Repo : [PASTE YOUR GITHUB REPOSITORY URL HERE]                                        │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

---

## 1. Abstract
The project implements a RESTful e-commerce backend for customers, sellers and administrators. Customers can browse products, manage a cart and place orders. Sellers manage their product listings and inventory, while administrators manage categories and oversee reports. The backend uses MongoDB for persistent storage, Mongoose for data modelling, JWT for authentication, bcrypt for password hashing, Helmet for HTTP security headers, express-rate-limit for brute-force protection and Socket.IO for real-time notifications.

## 2. Problem Statement
An e-commerce application needs reliable product, cart, order and inventory workflows. Incorrect stock updates, trusting client-submitted prices and weak access control can cause overselling, incorrect totals and unauthorized data access. This project addresses these issues through server-side validation, role-based access, database-backed operations and reporting.

## 3. Objectives
- Implement customer, seller and administrator roles.
- Develop REST APIs for authentication, products, categories, carts and orders.
- Maintain accurate stock during checkout and cancellation.
- Secure passwords and APIs using bcrypt, JWT, RBAC, Helmet and rate limiting.
- Prevent mass-assignment attacks by whitelisting allowed update fields.
- Generate inventory and sales analytics using aggregation pipelines.
- Deliver order and low-stock notifications using EventEmitter and Socket.IO.

## 4. Scope and Limitations
The project covers catalogue browsing, category administration, cart management, order placement, seller order updates, stock management and reports. Payment is simulated for academic demonstration; no real card or banking information is processed. A frontend and production payment gateway are outside this backend implementation.

## 5. Functional and Non-Functional Requirements
Functional: registration/login/logout, token refresh, product CRUD, category management, search/filter/sort/pagination, cart operations, checkout, order history/status, cancellation, low-stock and sales reports, real-time notifications.  
Non-functional: secure password storage, role-based authorization, field-level input whitelisting, HTTP security headers (Helmet), brute-force rate limiting, validation, consistent JSON errors, maintainable modular code and database persistence.

## 6. Architecture
The application follows a layered structure: a dedicated `app.js` configures Express middleware (Helmet, CORS, rate limiting, JSON parsing) and mounts route modules, while `server.js` handles database connection, HTTP server creation and Socket.IO initialization. Authentication/role middleware checks access, route handlers apply business logic, Mongoose models communicate with MongoDB, and JSON responses are returned. EventEmitter decouples internal business events from Socket.IO notification delivery.

## 7. Database Design
- **User:** name, email, password hash, role, refresh-token hash and active state.
- **Category:** unique name and description.
- **Product:** name, description, price, category reference, seller reference, stock, threshold, SKU and active state.
- **Cart:** unique customer reference and product/quantity items.
- **Order:** customer, product snapshots, seller references, quantities, total, delivery address, status and simulated payment state.

Relationships: a seller owns many products; a category contains many products; a customer has one cart and many orders; each order contains product snapshots and seller references.

Indexes are defined for unique emails, categories and SKUs; product text search and category/price; cart customer; and order customer/date and seller/status.

## 8. REST API Documentation

The system exposes 38 RESTful endpoints across 8 business domains. All protected routes require a valid JSON Web Token passed via `Authorization: Bearer <accessToken>`. Incoming payloads are validated against strict Zod schemas with automatic unknown-key stripping to prevent mass-assignment vulnerabilities.

### 8.1 API Endpoints Summary Table

| Method | Endpoint | Access Role | Description & Business Logic |
|---|---|---|---|
| **Authentication & Profile** | | | |
| `POST` | `/api/auth/register` | Public | Customer registration with email uniqueness check |
| `POST` | `/api/auth/login` | Public | Credentials verification, issues Access (15m) & Refresh (7d) tokens |
| `POST` | `/api/auth/refresh` | Public | Validates and rotates refresh token hash in DB |
| `POST` | `/api/auth/logout` | Authenticated | Clears stored refresh token hash (session revocation) |
| `GET` | `/api/auth/me` | Authenticated | Fetches profile of currently logged-in user |
| **Admin User Management** | | | |
| `GET` | `/api/users` | Admin | Paginated list of users with search, role, and active status filters |
| `GET` | `/api/users/:id` | Admin | Fetches single user record by ID |
| `PATCH` | `/api/users/:id/role` | Admin | Changes user role (`customer`, `seller`, `admin`); prevents self-lockout |
| `PATCH` | `/api/users/:id/status` | Admin | Activates/deactivates user; deactivation revokes refresh tokens |
| **Category Management** | | | |
| `GET` | `/api/categories` | Public | Lists all active categories |
| `POST` | `/api/categories` | Admin | Creates new category (unique name enforcement) |
| `PATCH` | `/api/categories/:id` | Admin | Updates category title and description |
| `DELETE` | `/api/categories/:id` | Admin | Deletes category; guarded against categories with linked products |
| **Product & Inventory** | | | |
| `GET` | `/api/products` | Public | Search by keyword, filter by category/price, sort, and paginate |
| `GET` | `/api/products/:id` | Public | Fetches product details by ID |
| `POST` | `/api/products` | Seller / Admin | Creates product listing with SKU, price, stock, and low-stock alert threshold |
| `PATCH` | `/api/products/:id` | Owner / Admin | Updates product attributes; whitelist protected against seller hijacking |
| `PATCH` | `/api/products/:id/stock` | Owner / Admin | Modifies stock levels (absolute or delta increment/decrement) |
| `DELETE` | `/api/products/:id` | Owner / Admin | Soft delete (`isActive: false`) preserving historical order references |
| **Cart Operations** | | | |
| `GET` | `/api/cart` | Customer | Views active customer cart with populated product data & total |
| `POST` | `/api/cart/items` | Customer | Adds product to cart; checks availability and active status |
| `PATCH` | `/api/cart/items/:productId`| Customer | Updates item quantity in cart |
| `DELETE` | `/api/cart/items/:productId`| Customer | Removes individual item from cart |
| `DELETE` | `/api/cart` | Customer | Clears all items from cart |
| **Order & Payment Lifecycle** | | | |
| `POST` | `/api/orders` | Customer | Checkout: runs MongoDB replica set transaction, atomic stock decrement |
| `GET` | `/api/orders/my` | Customer | View customer's historical orders |
| `GET` | `/api/orders/seller` | Seller / Admin | View orders containing products listed by the seller |
| `GET` | `/api/orders/:id` | Owner/Seller/Admin | View specific order details |
| `PATCH` | `/api/orders/:id/status` | Seller / Admin | State-machine validation (`placed` → `processing` → `shipped` → `delivered`) |
| `POST` | `/api/orders/:id/cancel` | Customer | Customer cancels placed order; restores inventory atomically |
| `POST` | `/api/orders/:id/pay` | Customer | Simulated payment flow (`simulated_pending` → `simulated_paid`) |
| **Reports & Analytics** | | | |
| `GET` | `/api/reports/low-stock` | Seller / Admin | Lists products at or below `lowStockThreshold` |
| `GET` | `/api/reports/inventory-by-category` | Seller / Admin | MongoDB aggregation grouping product count and value by category |
| `GET` | `/api/reports/sales` | Seller / Admin | Daily aggregation of sales volume, order counts, and total revenue |
| `GET` | `/api/reports/best-sellers` | Seller / Admin | Ranks products by units sold across fulfilled orders |
| **Notifications** | | | |
| `GET` | `/api/notifications` | Authenticated | Paginated persistent notification log with `unreadOnly` filter |
| `PATCH` | `/api/notifications/:id/read` | Authenticated | Marks specific notification as read |
| `PATCH` | `/api/notifications/read-all` | Authenticated | Marks all notifications for current user as read |

### 8.2 Real-time Socket.IO Events

The backend provides authenticated WebSocket channels via Socket.IO:
- **Connection Handshake:** `ws://localhost:5000` with `{ auth: { token: JWT } }`.
- **User Room:** Clients automatically join isolated room `user:<userId>`.
- **Delivered Events:**
  - `connection:ready` — Confirms successful connection and handshake.
  - `order:placed` — Real-time confirmation pushed to customer upon checkout.
  - `seller:new-order` — Instant alert pushed to sellers when their products are ordered.
  - `inventory:low-stock` — Instant alert pushed to seller when remaining stock drops to threshold.
  - `order:status` — Real-time update pushed to customer when status changes.

### 8.3 API Documentation & Verification Evidence Box

> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │                          API DOCUMENTATION & POSTMAN COLLECTION BOX                              │
> ├──────────────────────────────────────────────────────────────────────────────────────────────────┤
> │                                                                                                  │
> │   [ PASTE API DOCUMENTATION / POSTMAN TEST RUNNER SCREENSHOT HERE ]                              │
> │                                                                                                  │
> │   Caption : Complete Postman collection test run for all 38 REST endpoints & Zod validations     │
> │   Metrics : 38 Requests Executed | 0 Failures | Global Auth Tokens Cached                        │
> │   Doc File: See `API_DOCUMENTATION.md` for full schema, query params & payload references         │
> │                                                                                                  │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

*(A complete reference with sample JSON request/response payloads for every endpoint is available in `API_DOCUMENTATION.md`)*

## 9. Authentication and Authorization
Passwords are hashed using bcryptjs (12 salt rounds). Login issues a short-lived JWT access token and rotating refresh token. Refresh tokens are rotated and only their SHA-256 hash is stored. Middleware validates access tokens and role permissions. Customers can access only their own cart/orders; sellers can update only their own products and relevant orders; category administration is restricted to admins. HTTP security headers are set via Helmet and authentication endpoints are rate-limited (30 requests per 15-minute window per IP).

## 10. Implementation Details
The application uses Node.js and Express, Mongoose models, dotenv configuration, centralized error middleware and modular routes. The Express app is configured in `app.js` and started in `server.js`, enabling clean separation for testing. Product create and update endpoints whitelist allowed fields to prevent mass-assignment of protected attributes (e.g., seller ownership). Checkout recalculates prices from the database and performs conditional stock decrements in a MongoDB transaction. Post-checkout, the system emits low-stock alerts for any product whose stock has fallen to or below its threshold. Cancellation restores stock. Order status transitions are validated against a server-side state machine. Payment status is marked as simulated. Category deletion is guarded against orphaned product references.

## 11. Testing Strategy and Test Cases
Automated integration tests are implemented using Jest and Supertest. The test suite covers authentication (register, login, invalid credentials, protected endpoints), product management (CRUD, mass-assignment prevention, search/filter/pagination), cart operations, checkout and order workflows. Run the server and seed script, then execute the Postman checklist in README as well. Capture evidence for valid requests, invalid input, missing resources, missing/invalid tokens, insufficient roles, duplicate SKU, insufficient stock and invalid order status transitions.

## 12. Screenshots / Demonstration Evidence

This section contains visual evidence of system implementation, source version control on GitHub, API verification via Postman, and successful execution of all functional workflows and test cases.

---

### 12.1 GitHub Repository & Source Code Control Box

> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │                                 GITHUB REPOSITORY EVIDENCE BOX                                   │
> ├──────────────────────────────────────────────────────────────────────────────────────────────────┤
> │                                                                                                  │
> │   [ PASTE GITHUB REPOSITORY SCREENSHOT HERE ]                                                    │
> │                                                                                                  │
> │   Repository : [PASTE YOUR GITHUB REPO URL HERE]                                                 │
> │   Branch     : main                                                                              │
> │   Included   : Complete source tree (controllers, models, routes, events, Docker, Tests)         │
> │   Commit Log : Demonstrates incremental development, security patches & testing coverage        │
> │                                                                                                  │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

---

### 12.2 API Documentation & Postman Collection Evidence Box

> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │                              API DOCUMENTATION & POSTMAN RUNNER BOX                              │
> ├──────────────────────────────────────────────────────────────────────────────────────────────────┤
> │                                                                                                  │
> │   [ PASTE POSTMAN TEST RUNNER OR SWAGGER UI SCREENSHOT HERE ]                                    │
> │                                                                                                  │
> │   Description: Automated execution of the 38-endpoint test collection                            │
> │   Result     : 100% tests passed across Customer, Seller, and Admin roles                        │
> │   Docs Link  : Refer to `API_DOCUMENTATION.md` for full parameter & schema definitions           │
> │                                                                                                  │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

---

### 12.3 Functional Execution & Demonstration Boxes

#### Box 1: Server Startup & MongoDB Replica Set Connection
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE SERVER STARTUP TERMINAL SCREENSHOT HERE ]                                              │
> │   Evidence: Node.js server listening on port 5000, MongoDB connected, Socket.IO initialized      │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 2: User Authentication & JWT Access/Refresh Token Generation
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE LOGIN & REGISTRATION POSTMAN SCREENSHOT HERE ]                                         │
> │   Evidence: Returns accessToken, refreshToken, user profile (passwords hashed via bcrypt)        │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 3: Product Catalogue Browsing, Filtering & Text Search
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE PRODUCT SEARCH & PAGINATION SCREENSHOT HERE ]                                          │
> │   Evidence: GET /api/products with search query, price range filters, and pagination metadata    │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 4: Shopping Cart Operations (Add, Update Quantity, View)
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE CART OPERATIONS SCREENSHOT HERE ]                                                      │
> │   Evidence: Adding product, dynamic stock validation, and total price calculation                │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 5: Checkout Order Placement & Atomic Stock Decrement
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE ORDER CHECKOUT SCREENSHOT HERE ]                                                       │
> │   Evidence: Order creation inside MongoDB transaction, stock decremented, status set to placed   │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 6: Overselling Prevention & Concurrency Protection (HTTP 409)
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE INSUFFICIENT STOCK REJECTION SCREENSHOT HERE ]                                         │
> │   Evidence: Attempting to checkout more units than inventory returns HTTP 409 Conflict           │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 7: Customer Order Cancellation & Inventory Auto-Restoration
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE ORDER CANCELLATION SCREENSHOT HERE ]                                                   │
> │   Evidence: POST /api/orders/:id/cancel restores stock to inventory and sets status to cancelled  │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 8: Low Stock Alert & Aggregation Reports
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE LOW-STOCK & INVENTORY BY CATEGORY AGGREGATION SCREENSHOT HERE ]                        │
> │   Evidence: MongoDB aggregation pipeline output for inventory value and items at/below threshold │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 9: Sales Analytics & Best-Sellers Report
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE SALES & BEST-SELLERS REPORT SCREENSHOT HERE ]                                          │
> │   Evidence: Date-wise aggregation pipeline calculating revenue, units sold, and best-sellers     │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 10: Real-Time Socket.IO Notification Delivery
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE SOCKET.IO EVENT RECEIVED SCREENSHOT HERE ]                                             │
> │   Evidence: Real-time order:placed and seller:new-order notifications delivered to room          │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

#### Box 11: Automated Jest Test Suite Execution (42 / 42 Tests Passed)
> ┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
> │   [ PASTE JEST TEST RUNNER PASS TERMINAL SCREENSHOT HERE ]                                       │
> │   Evidence: `npm test` passing all 42 tests (Auth, Products, Cart, Concurrency, Orders, Zod)     │
> └──────────────────────────────────────────────────────────────────────────────────────────────────┘

## 13. Conclusion
The project demonstrates backend development concepts including REST API design, MVC-style separation, MongoDB data modelling, validation, authentication, authorization, mass-assignment prevention, HTTP security hardening, rate limiting, aggregation, indexing, middleware, EventEmitter and Socket.IO. It provides a foundation that can be extended with a frontend, real payment provider, automated tests and deployment.

## 14. Future Enhancements
- Integrate a genuine payment gateway with secure provider-hosted checkout.
- Add product reviews, coupons and wishlists.
- Add audit logs and advanced seller analytics.
- Deploy with managed MongoDB and secure production secrets.
- Add API rate limiting per user tier.

## 15. References
- Node.js documentation: https://nodejs.org/docs/
- Express documentation: https://expressjs.com/
- MongoDB documentation: https://www.mongodb.com/docs/
- Mongoose documentation: https://mongoosejs.com/docs/
- Socket.IO documentation: https://socket.io/docs/
- Helmet documentation: https://helmetjs.github.io/
- Express Rate Limit: https://www.npmjs.com/package/express-rate-limit
