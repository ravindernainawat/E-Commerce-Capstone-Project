# REST API Documentation
## E-Commerce and Inventory Management System (Capstone Project)

**Base URL:** `http://localhost:5000/api`  
**Authentication Scheme:** `Authorization: Bearer <access_token>` (JWT)  
**Data Format:** JSON (`Content-Type: application/json`)  
**Rate Limiting:** 30 requests per 15 minutes on auth endpoints; global Helmet headers enabled.

---

## Table of Contents
1. [Authentication Endpoints (`/api/auth`)](#1-authentication-endpoints-apiauth)
2. [User Management Endpoints - Admin (`/api/users`)](#2-user-management-endpoints---admin-apiusers)
3. [Category Endpoints (`/api/categories`)](#3-category-endpoints-apicategories)
4. [Product & Inventory Endpoints (`/api/products`)](#4-product--inventory-endpoints-apiproducts)
5. [Cart Endpoints (`/api/cart`)](#5-cart-endpoints-apicart)
6. [Order & Payment Endpoints (`/api/orders`)](#6-order--payment-endpoints-apiorders)
7. [Reports & Analytics Endpoints (`/api/reports`)](#7-reports--analytics-endpoints-apireports)
8. [Notification Endpoints (`/api/notifications`)](#8-notification-endpoints-apinotifications)
9. [Real-time Events (Socket.IO)](#9-real-time-events-socketio)
10. [Standard HTTP Status Codes & Error Format](#10-standard-http-status-codes--error-format)

---

## Summary of All API Endpoints

| # | Method | Endpoint | Access Role | Description |
|---|---|---|---|---|
| **1** | `POST` | `/api/auth/register` | Public | Register customer account |
| **2** | `POST` | `/api/auth/login` | Public | Authenticate user & get JWT pair |
| **3** | `POST` | `/api/auth/refresh` | Public | Rotate refresh token & get new tokens |
| **4** | `POST` | `/api/auth/logout` | Authenticated | Invalidate current refresh token |
| **5** | `GET` | `/api/auth/me` | Authenticated | Get currently authenticated profile |
| **6** | `GET` | `/api/users` | Admin | List all users (paginated, filtered) |
| **7** | `GET` | `/api/users/:id` | Admin | Get user details by ID |
| **8** | `PATCH` | `/api/users/:id/role` | Admin | Update user role (`customer`, `seller`, `admin`) |
| **9** | `PATCH` | `/api/users/:id/status` | Admin | Activate or deactivate user account |
| **10** | `GET` | `/api/categories` | Public | List all product categories |
| **11** | `POST` | `/api/categories` | Admin | Create a new category |
| **12** | `PATCH` | `/api/categories/:id` | Admin | Update category name/description |
| **13** | `DELETE` | `/api/categories/:id` | Admin | Delete category (blocked if products linked) |
| **14** | `GET` | `/api/products` | Public | Search, filter, sort & paginate products |
| **15** | `GET` | `/api/products/:id` | Public | Get product details by ID |
| **16** | `POST` | `/api/products` | Seller / Admin | Create a new product listing |
| **17** | `PATCH` | `/api/products/:id` | Owner / Admin | Update product details (mass-assignment protected) |
| **18** | `PATCH` | `/api/products/:id/stock` | Owner / Admin | Adjust product stock (absolute or delta) |
| **19** | `DELETE` | `/api/products/:id` | Owner / Admin | Soft-deactivate a product |
| **20** | `GET` | `/api/cart` | Customer | View customer cart with item details |
| **21** | `POST` | `/api/cart/items` | Customer | Add product to cart |
| **22** | `PATCH` | `/api/cart/items/:productId` | Customer | Update quantity of an item in cart |
| **23** | `DELETE` | `/api/cart/items/:productId` | Customer | Remove specific product from cart |
| **24** | `DELETE` | `/api/cart` | Customer | Clear entire cart |
| **25** | `POST` | `/api/orders` | Customer | Checkout cart into placed order (Atomic Transaction) |
| **26** | `GET` | `/api/orders/my` | Customer | View customer's own order history |
| **27** | `GET` | `/api/orders/seller` | Seller / Admin | View orders containing seller's items |
| **28** | `GET` | `/api/orders/:id` | Customer/Seller/Admin | View specific order details |
| **29** | `PATCH` | `/api/orders/:id/status` | Seller / Admin | Transition order status (state-machine enforced) |
| **30** | `POST` | `/api/orders/:id/cancel` | Customer | Cancel placed order & restore inventory |
| **31** | `POST` | `/api/orders/:id/pay` | Customer | Simulate payment (`simulated_pending` → `simulated_paid`) |
| **32** | `GET` | `/api/reports/low-stock` | Seller / Admin | List products at or below low stock threshold |
| **33** | `GET` | `/api/reports/inventory-by-category` | Seller / Admin | Aggregation of stock & inventory value by category |
| **34** | `GET` | `/api/reports/sales` | Seller / Admin | Daily sales, orders count & total revenue aggregation |
| **35** | `GET` | `/api/reports/best-sellers` | Seller / Admin | Top-selling products ranked by units sold |
| **36** | `GET` | `/api/notifications` | Authenticated | Get paginated user notifications (with unread filter) |
| **37** | `PATCH` | `/api/notifications/:id/read` | Authenticated | Mark single notification as read |
| **38** | `PATCH` | `/api/notifications/read-all` | Authenticated | Mark all user notifications as read |

---

## Detailed Endpoint Specifications

### 1. Authentication Endpoints (`/api/auth`)

#### 1.1 Register Customer
- **Endpoint:** `POST /api/auth/register`
- **Access:** Public
- **Validation:** Zod schema (`name` min 2 chars, valid `email`, `password` min 6 chars)
- **Request Body:**
```json
{
  "name": "Asha Kumar",
  "email": "asha@example.com",
  "password": "AshaPass123!"
}
```
- **Response (201 Created):**
```json
{
  "message": "User registered successfully",
  "user": {
    "id": "673cf81290ab123456789012",
    "name": "Asha Kumar",
    "email": "asha@example.com",
    "role": "customer"
  }
}
```
- **Error Codes:** `400 Bad Request` (validation error), `409 Conflict` (email already registered).

---

#### 1.2 User Login
- **Endpoint:** `POST /api/auth/login`
- **Access:** Public
- **Request Body:**
```json
{
  "email": "customer@example.com",
  "password": "CustomerPass123!"
}
```
- **Response (200 OK):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "7a8b9c0d1e2f...",
  "user": {
    "id": "673cf81290ab123456789012",
    "name": "Customer User",
    "email": "customer@example.com",
    "role": "customer"
  }
}
```
- **Error Codes:** `400 Bad Request` (missing fields), `401 Unauthorized` (invalid email or password, or inactive account).

---

#### 1.3 Refresh Access Token
- **Endpoint:** `POST /api/auth/refresh`
- **Access:** Public
- **Request Body:**
```json
{
  "refreshToken": "7a8b9c0d1e2f..."
}
```
- **Response (200 OK):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.new...",
  "refreshToken": "8b9c0d1e2f3a.new..."
}
```
- **Error Codes:** `400 Bad Request`, `401 Unauthorized` (token expired/invalid/tampered).

---

#### 1.4 Logout
- **Endpoint:** `POST /api/auth/logout`
- **Access:** Authenticated (`Bearer <token>`)
- **Request Body:** None
- **Response (200 OK):**
```json
{
  "message": "Logged out successfully"
}
```

---

#### 1.5 Get Current User Profile
- **Endpoint:** `GET /api/auth/me`
- **Access:** Authenticated (`Bearer <token>`)
- **Response (200 OK):**
```json
{
  "user": {
    "id": "673cf81290ab123456789012",
    "name": "Customer User",
    "email": "customer@example.com",
    "role": "customer"
  }
}
```

---

### 2. User Management Endpoints - Admin (`/api/users`)

#### 2.1 List Users
- **Endpoint:** `GET /api/users`
- **Access:** Admin only
- **Query Parameters:**
  - `page` (default: 1)
  - `limit` (default: 20)
  - `role` (`customer` | `seller` | `admin`)
  - `isActive` (`true` | `false`)
  - `search` (matches name or email)
- **Response (200 OK):**
```json
{
  "users": [
    {
      "_id": "673cf81290ab123456789012",
      "name": "Seller User",
      "email": "seller@example.com",
      "role": "seller",
      "isActive": true,
      "createdAt": "2026-11-20T10:00:00.000Z"
    }
  ],
  "total": 1,
  "page": 1,
  "totalPages": 1
}
```

---

#### 2.2 Change User Role
- **Endpoint:** `PATCH /api/users/:id/role`
- **Access:** Admin only
- **Request Body:**
```json
{
  "role": "seller"
}
```
- **Response (200 OK):**
```json
{
  "message": "User role updated successfully",
  "user": {
    "id": "673cf81290ab123456789012",
    "name": "Asha Kumar",
    "role": "seller"
  }
}
```
*(Note: Admins are prevented from changing their own role to prevent lockout.)*

---

#### 2.3 Activate / Deactivate User Status
- **Endpoint:** `PATCH /api/users/:id/status`
- **Access:** Admin only
- **Request Body:**
```json
{
  "isActive": false
}
```
- **Response (200 OK):**
```json
{
  "message": "User deactivated successfully",
  "user": {
    "id": "673cf81290ab123456789012",
    "isActive": false
  }
}
```
*(Note: Deactivation immediately revokes active refresh tokens, forcing logout.)*

---

### 3. Category Endpoints (`/api/categories`)

#### 3.1 List Categories
- **Endpoint:** `GET /api/categories`
- **Access:** Public
- **Response (200 OK):**
```json
[
  {
    "_id": "673cf81290ab123456789050",
    "name": "Electronics",
    "description": "Gadgets, audio, computing"
  }
]
```

---

#### 3.2 Create Category
- **Endpoint:** `POST /api/categories`
- **Access:** Admin only
- **Request Body:**
```json
{
  "name": "Home Appliances",
  "description": "Kitchen and living room appliances"
}
```
- **Response (201 Created):** Category object
- **Error Codes:** `409 Conflict` (if category name already exists).

---

#### 3.3 Delete Category
- **Endpoint:** `DELETE /api/categories/:id`
- **Access:** Admin only
- **Response (200 OK):** `{"message": "Category deleted successfully"}`
- **Integrity Guard:** Returns `409 Conflict` if active products reference this category, preventing orphaned records.

---

### 4. Product & Inventory Endpoints (`/api/products`)

#### 4.1 Browse, Search & Filter Products
- **Endpoint:** `GET /api/products`
- **Access:** Public
- **Query Parameters:**
  - `search`: Keyword string (searches name and description via MongoDB text index)
  - `category`: Category ObjectId
  - `minPrice`, `maxPrice`: Numeric price range
  - `sort`: `price` | `name` | `stock` | `createdAt` (default: `createdAt`)
  - `order`: `asc` | `desc` (default: `desc`)
  - `page`: Page number (default: 1)
  - `limit`: Items per page (default: 10)
- **Response (200 OK):**
```json
{
  "products": [
    {
      "_id": "673cf81290ab123456789099",
      "name": "Wireless Mouse",
      "description": "Ergonomic 2.4GHz mouse",
      "price": 499,
      "category": {
        "_id": "673cf81290ab123456789050",
        "name": "Electronics"
      },
      "seller": {
        "_id": "673cf81290ab123456789011",
        "name": "Seller User"
      },
      "stock": 45,
      "lowStockThreshold": 10,
      "sku": "ELE-MOU-001",
      "isActive": true
    }
  ],
  "total": 1,
  "page": 1,
  "totalPages": 1
}
```

---

#### 4.2 Create Product Listing
- **Endpoint:** `POST /api/products`
- **Access:** Seller / Admin
- **Request Body:**
```json
{
  "name": "Mechanical Keyboard",
  "description": "RGB Backlit mechanical keyboard with blue switches",
  "price": 2499,
  "category": "673cf81290ab123456789050",
  "stock": 25,
  "lowStockThreshold": 5,
  "sku": "ELE-KEY-002"
}
```
- **Response (201 Created):** Created product document with populated category and seller.
- **Security:** Seller ID is automatically set from authenticated token (`req.user.id`).

---

#### 4.3 Update Product Details
- **Endpoint:** `PATCH /api/products/:id`
- **Access:** Owner Seller / Admin
- **Request Body (Whitelisted fields only):**
```json
{
  "price": 2299,
  "description": "Updated description with new details"
}
```
- **Security:** Protected against mass-assignment; attempts to inject `seller`, `_id`, or `createdAt` are ignored or rejected.

---

#### 4.4 Adjust Stock Level
- **Endpoint:** `PATCH /api/products/:id/stock`
- **Access:** Owner Seller / Admin
- **Request Body (Accepts absolute `stock` or relative `delta`):**
```json
{
  "delta": 15
}
```
*(or `{"stock": 40}`)*
- **Response (200 OK):**
```json
{
  "message": "Stock updated successfully",
  "product": {
    "id": "673cf81290ab123456789099",
    "name": "Mechanical Keyboard",
    "stock": 40,
    "lowStockThreshold": 5
  }
}
```

---

#### 4.5 Deactivate Product (Soft Delete)
- **Endpoint:** `DELETE /api/products/:id`
- **Access:** Owner Seller / Admin
- **Response (200 OK):**
```json
{
  "message": "Product deactivated successfully"
}
```

---

### 5. Cart Endpoints (`/api/cart`)

#### 5.1 View Cart
- **Endpoint:** `GET /api/cart`
- **Access:** Customer only
- **Response (200 OK):**
```json
{
  "_id": "673cf81290ab1234567890aa",
  "user": "673cf81290ab123456789012",
  "items": [
    {
      "product": {
        "_id": "673cf81290ab123456789099",
        "name": "Wireless Mouse",
        "price": 499,
        "stock": 45
      },
      "quantity": 2,
      "price": 499
    }
  ],
  "totalPrice": 998
}
```

---

#### 5.2 Add Item to Cart
- **Endpoint:** `POST /api/cart/items`
- **Access:** Customer only
- **Request Body:**
```json
{
  "productId": "673cf81290ab123456789099",
  "quantity": 2
}
```
- **Response (200 OK):** Updated cart document.
- **Validation:** Verifies product exists, is active, and requested quantity does not exceed current stock.

---

#### 5.3 Update Item Quantity in Cart
- **Endpoint:** `PATCH /api/cart/items/:productId`
- **Access:** Customer only
- **Request Body:**
```json
{
  "quantity": 3
}
```

---

#### 5.4 Remove Item from Cart
- **Endpoint:** `DELETE /api/cart/items/:productId`
- **Access:** Customer only
- **Response (200 OK):** Updated cart document.

---

#### 5.5 Clear Cart
- **Endpoint:** `DELETE /api/cart`
- **Access:** Customer only
- **Response (200 OK):** `{"message": "Cart cleared successfully"}`

---

### 6. Order & Payment Endpoints (`/api/orders`)

#### 6.1 Checkout Cart to Create Order
- **Endpoint:** `POST /api/orders`
- **Access:** Customer only
- **Transaction Details:** Executed inside an isolated MongoDB replica set multi-document transaction (`session.withTransaction`). Ensures atomic stock decrement, verification of live product prices, and cart clearing.
- **Request Body:**
```json
{
  "deliveryAddress": "Flat 301, Lakeview Apartments, Sector 14, Gurgaon, Haryana 122001"
}
```
- **Response (201 Created):**
```json
{
  "message": "Order placed successfully",
  "order": {
    "_id": "673cf81290ab123456789111",
    "customer": "673cf81290ab123456789012",
    "items": [
      {
        "product": "673cf81290ab123456789099",
        "name": "Wireless Mouse",
        "price": 499,
        "quantity": 2,
        "seller": "673cf81290ab123456789011"
      }
    ],
    "totalAmount": 998,
    "deliveryAddress": "Flat 301, Lakeview Apartments...",
    "status": "placed",
    "payment": "simulated_pending",
    "createdAt": "2026-11-25T14:00:00.000Z"
  }
}
```
- **Side Effects:**
  - Emits `order-placed` event via EventEmitter.
  - Pushes real-time notification to Customer & Sellers via Socket.IO.
  - Stores persistent notification in MongoDB.
  - Emits `stock-low` event if any purchased product falls to or below its threshold.

---

#### 6.2 View Customer Orders
- **Endpoint:** `GET /api/orders/my`
- **Access:** Customer only
- **Response (200 OK):** Array of customer's own order documents.

---

#### 6.3 View Seller Orders
- **Endpoint:** `GET /api/orders/seller`
- **Access:** Seller / Admin
- **Response (200 OK):** Orders containing products listed by the seller.

---

#### 6.4 Get Order Details
- **Endpoint:** `GET /api/orders/:id`
- **Access:** Customer (owner), Seller (of any item in order), or Admin
- **Response (200 OK):** Complete order details.

---

#### 6.5 Update Order Status
- **Endpoint:** `PATCH /api/orders/:id/status`
- **Access:** Seller / Admin
- **State Machine Rules:**
  - `placed` → `processing` or `cancelled`
  - `processing` → `shipped` or `cancelled`
  - `shipped` → `delivered`
- **Request Body:**
```json
{
  "status": "processing"
}
```
- **Response (200 OK):** Updated order document.
- **Stock Restoration:** If status changes to `cancelled`, all items' stock is atomically returned to inventory.

---

#### 6.6 Cancel Placed Order (Customer Self-Cancellation)
- **Endpoint:** `POST /api/orders/:id/cancel`
- **Access:** Customer only (own order)
- **Condition:** Order must currently be in `placed` status.
- **Request Body:** None
- **Response (200 OK):**
```json
{
  "message": "Order cancelled successfully and inventory restored",
  "order": {
    "_id": "673cf81290ab123456789111",
    "status": "cancelled",
    "payment": "simulated_refunded"
  }
}
```

---

#### 6.7 Simulate Payment
- **Endpoint:** `POST /api/orders/:id/pay`
- **Access:** Customer only (own order)
- **Condition:** Order must have `payment: "simulated_pending"` and must not be cancelled.
- **Request Body:** None
- **Response (200 OK):**
```json
{
  "message": "Payment completed successfully (simulated)",
  "order": {
    "_id": "673cf81290ab123456789111",
    "status": "placed",
    "payment": "simulated_paid"
  }
}
```

---

### 7. Reports & Analytics Endpoints (`/api/reports`)

#### 7.1 Low Stock Report
- **Endpoint:** `GET /api/reports/low-stock`
- **Access:** Seller / Admin
- **Description:** Returns all active products where `stock <= lowStockThreshold`.
- **Response (200 OK):** Array of products needing restock.

---

#### 7.2 Inventory by Category
- **Endpoint:** `GET /api/reports/inventory-by-category`
- **Access:** Seller / Admin
- **MongoDB Aggregation:** `$match` active → `$group` by category with `$sum` totalStock & totalValue → `$lookup` category details.
- **Response (200 OK):**
```json
[
  {
    "_id": "673cf81290ab123456789050",
    "categoryName": "Electronics",
    "totalProducts": 12,
    "totalStock": 340,
    "totalValue": 450000
  }
]
```

---

#### 7.3 Sales Report
- **Endpoint:** `GET /api/reports/sales`
- **Access:** Seller / Admin
- **MongoDB Aggregation:** Filters non-cancelled orders → `$unwind` items → `$group` by date (`$dateToString`) → sums quantity and revenue.
- **Response (200 OK):**
```json
[
  {
    "_id": "2026-11-25",
    "totalOrders": 14,
    "totalUnits": 32,
    "totalRevenue": 28500
  }
]
```

---

#### 7.4 Best Sellers Report
- **Endpoint:** `GET /api/reports/best-sellers`
- **Access:** Seller / Admin
- **MongoDB Aggregation:** Aggregates sold units across fulfilled orders, sorted in descending order of volume.
- **Response (200 OK):** Top-selling items.

---

### 8. Notification Endpoints (`/api/notifications`)

#### 8.1 List User Notifications
- **Endpoint:** `GET /api/notifications`
- **Access:** Authenticated user
- **Query Parameters:** `unreadOnly=true`, `page=1`, `limit=20`
- **Response (200 OK):**
```json
{
  "notifications": [
    {
      "_id": "673cf81290ab123456789222",
      "user": "673cf81290ab123456789012",
      "type": "order:status",
      "data": {
        "orderId": "673cf81290ab123456789111",
        "status": "processing"
      },
      "read": false,
      "createdAt": "2026-11-25T14:30:00.000Z"
    }
  ],
  "total": 1,
  "unreadCount": 1
}
```

---

#### 8.2 Mark Notification as Read
- **Endpoint:** `PATCH /api/notifications/:id/read`
- **Access:** Authenticated user
- **Response (200 OK):** `{"message": "Notification marked as read"}`

---

#### 8.3 Mark All as Read
- **Endpoint:** `PATCH /api/notifications/read-all`
- **Access:** Authenticated user
- **Response (200 OK):** `{"message": "All notifications marked as read"}`

---

## 9. Real-time Events (Socket.IO)

The backend provides persistent WebSocket rooms using Socket.IO.

### Connection & Authentication
- **URL:** `ws://localhost:5000` (or `http://localhost:5000` with polling/websocket)
- **Auth Payload:**
```javascript
const socket = io("http://localhost:5000", {
  auth: { token: "<ACCESS_TOKEN>" }
});
```
- Upon verification, the user joins a private room: `user:<userId>`.

### Events Emitted to Client:

| Event Name | Target Room | Trigger | Payload |
|---|---|---|---|
| `connection:ready` | Connecting socket | Immediate upon auth | `{"message": "Connected", "userId": "..."}` |
| `order:placed` | Customer (`user:<id>`) | Successful checkout | `{"orderId": "...", "totalAmount": 998}` |
| `seller:new-order` | Seller (`user:<id>`) | Customer buys seller's item | `{"orderId": "...", "items": [...]}` |
| `inventory:low-stock` | Seller (`user:<id>`) | Product stock drops ≤ threshold | `{"productId": "...", "name": "...", "stock": 4}` |
| `order:status` | Customer (`user:<id>`) | Seller or Admin changes status | `{"orderId": "...", "status": "shipped"}` |

---

## 10. Standard HTTP Status Codes & Error Format

### Consistent Error Response Body:
All 4xx and 5xx responses conform to a predictable structure:
```json
{
  "message": "Human-readable error explanation",
  "errors": [
    {
      "field": "price",
      "message": "Price must be a positive number"
    }
  ]
}
```

### HTTP Status Code Usage:
- `200 OK` — Successful retrieval or update.
- `201 Created` — Resource created (User, Product, Order, Category).
- `400 Bad Request` — Zod schema validation failed, missing required fields.
- `401 Unauthorized` — Missing, invalid, or expired JWT token.
- `403 Forbidden` — Authenticated, but insufficient role permissions.
- `404 Not Found` — Resource ID does not exist in database.
- `409 Conflict` — Duplicate key (e.g. SKU, Email) or business state violation (e.g. insufficient stock).
- `500 Internal Server Error` — Unhandled server exception.
