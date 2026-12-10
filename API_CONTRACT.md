# Lunch Box Vizag — API Contract (v2, production)

This is the single source of truth for the **backend**, the **admin panel**, the **customer app** (`dabbawala_customer`) and the **delivery app** (`dabbawala_delivery`).

- Base URL: `http://<host>:3000/api/v1` (production: `https://api.lunchboxvizag.in/api/v1`)
- Auth header (protected routes): `Authorization: Bearer <accessToken>`
- Content-Type: `application/json` (avatar upload: `multipart/form-data`, field `avatar`)
- All dates are ISO-8601 UTC strings (e.g. `2026-12-05T06:40:00.000Z`) unless the field ends in `Ms` (epoch milliseconds).
- There is **no seeded, dummy or mock data**. Every list starts empty and fills from real usage.

## Response envelope

Success:
```json
{ "success": true, "message": "Operation successful", "data": {} }
```
Error (4xx / 5xx):
```json
{ "success": false, "message": "Invalid OTP", "errorCode": "INVALID_OTP" }
```
Validation errors use `errorCode: "VALIDATION_ERROR"` and a human-readable `message`.

### Error codes
`VALIDATION_ERROR`, `UNAUTHORIZED`, `TOKEN_EXPIRED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_OTP`, `OTP_EXPIRED`, `OTP_NOT_REQUESTED`, `OTP_ATTEMPTS_EXCEEDED`, `PARTNER_NOT_REGISTERED`, `PARTNER_INACTIVE`, `CUSTOMER_NOT_FOUND`, `PARTNER_NOT_FOUND`, `ADDRESS_NOT_FOUND`, `CHILD_NOT_FOUND`, `ORDER_NOT_FOUND`, `INVALID_ORDER_STATE`, `ORDER_NOT_ASSIGNED_TO_YOU`, `BOX_COUNT_MISMATCH`, `PARTNER_OFF_DUTY`, `INSUFFICIENT_BALANCE`, `PAYOUT_NOT_FOUND`, `ZONE_NOT_FOUND`, `MAPS_UNAVAILABLE`, `INVALID_CREDENTIALS`, `CONFLICT`, `INTERNAL_SERVER_ERROR`.

Clients must show `message` to the user and on `401` try **one** token refresh, then log out.

---

## Order lifecycle (shared by all apps)

```
pending ──(admin verifies packing)──► confirmed ──(admin assigns partner)──► assigned
   │                                     │                                      │
   │  (admin may assign directly from pending)                                  │ partner taps ACCEPT (no reject)
   ▼                                                                            ▼
cancelled ◄── customer (pending/confirmed/assigned) / admin (anything before delivered)
                                                                          arriving_pickup
                                                         partner enters PICKUP OTP + box count
                                                                                ▼
                                                                           in_transit
                                                 partner enters DROP OTP + handedOverTo at school
                                                                                ▼
                                                                            delivered
```

| status | meaning | customer app label | partner app |
|---|---|---|---|
| `pending` | Order placed, waiting for admin verification | Order placed | not visible |
| `confirmed` | Admin verified packing and delivery details | Verified · finding partner | not visible |
| `assigned` | Admin assigned a partner, waiting for partner to accept | Partner assigned | appears in **New assignments** with only an **Accept** button |
| `arriving_pickup` | Partner accepted, travelling to pickup | Partner on the way to pickup | active trip, pickup leg |
| `in_transit` | Pickup OTP + box count verified | Lunch box on the way | active trip, drop leg |
| `delivered` | Drop OTP verified at school | Delivered | history |
| `cancelled` | Cancelled | Cancelled | removed |

`handedOverTo` allowed values: `"School Gate / Watchman"`, `"Student"`, `"School Reception"`.

---

## Shared objects

### Order
Returned by every order endpoint **and identical to the Firestore document `orders/{orderId}`** (so the apps can use one model for REST and realtime).
```json
{
  "orderId": "LB10001",
  "customerId": "cus_9fK2...",
  "customerName": "Hemani Pedapudi",
  "customerPhone": "+91 98765 43210",
  "partnerId": "ptn_x81...",
  "partner": {
    "id": "ptn_x81...", "name": "Ramesh Kumar", "partnerCode": "LBV-001",
    "phone": "+91 90000 00000", "rating": 4.8, "vehicleType": "Scooter",
    "vehicleNumber": "AP39K4821", "avatarUrl": "https://..."
  },
  "status": "in_transit",
  "pickupAddress": { "label": "Home", "area": "Sector 4, MVP Colony", "landmark": "Near Rythu Bazaar", "lat": 17.7413, "lng": 83.334 },
  "dropAddress":   { "label": "Sri Prakash Vidyaniketan", "area": "Main Gate, MVP Colony", "landmark": "", "lat": 17.7448, "lng": 83.3392 },
  "dropTag": "School",
  "dabbaType": "School Lunch Box",
  "weightKg": 1.0,
  "boxCount": 1,
  "childId": "chd_...",
  "recipientName": "Aarav Pedapudi",
  "recipientPhone": "+91 98765 43210",
  "classroomNote": "Class 5B · Main School Gate",
  "timeSlot": "Ready Now",
  "paymentMethod": "Cash on Delivery",
  "paymentCollectionPoint": "Pickup",
  "paymentStatus": "pending",
  "planType": "Monthly Subscription",
  "fare": 1800,
  "partnerEarnings": 185,
  "distanceKm": 3.8,
  "estimatedMinutes": 14,
  "live": { "lat": 17.7429, "lng": 83.3365, "etaMinutes": 6, "remainingKm": 1.9, "updatedAt": "..." },
  "packing": { "verified": true, "notes": "2 steel boxes, sealed", "verifiedAt": "..." },
  "handedOverTo": null,
  "rating": null,
  "ratingComment": null,
  "cancelReason": null,
  "cancelledBy": null,
  "timeline": {
    "placedAt": "...", "confirmedAt": "...", "assignedAt": "...", "acceptedAt": "...",
    "pickedUpAt": "...", "deliveredAt": null, "cancelledAt": null
  },
  "createdAt": "...",
  "updatedAt": "..."
}
```
- `partner` and `partnerId` are `null` until assigned. `live` is `null` until the partner starts pushing GPS.
- `paymentMethod`: `"Cash on Delivery"` | `"UPI"`. `paymentCollectionPoint`: `"Pickup"` | `"Drop"`. `paymentStatus`: `"pending"` | `"collected"` (set automatically when the partner verifies the matching OTP).
- OTPs are **never** in the order object or in Firestore `orders/*`. The customer gets them only from `GET /customer/orders/:orderId` (`pickupOtp`, `dropOtp`).

### Customer
```json
{ "id": "cus_...", "userName": "Hemani Pedapudi", "phone": "+91 98765 43210", "email": "hemani@example.com",
  "avatarUrl": "https://...", "totalOrders": 14, "savedAddressCount": 3, "childrenCount": 2, "createdAt": "..." }
```
`userName`, `email`, `avatarUrl` may be empty strings for a brand-new customer → the app must ask the user to complete the profile.

### Partner
```json
{ "id": "ptn_...", "partnerCode": "LBV-001", "partnerName": "Ramesh Kumar", "phone": "+91 90000 00000",
  "email": "", "avatarUrl": "", "zone": "MVP Colony", "vehicleType": "Scooter", "vehicleNumber": "AP39K4821",
  "upiId": "ramesh@oksbi", "rating": 4.8, "ratingCount": 25, "isOnDuty": true, "isActive": true,
  "location": { "lat": 17.74, "lng": 83.33, "updatedAt": "..." }, "createdAt": "..." }
```

### Saved address
```json
{ "id": "adr_...", "tag": "School", "label": "Sri Prakash Vidyaniketan", "secondaryInfo": "Aarav · Class 5 · Sec B",
  "area": "Main Gate, MVP Colony, Visakhapatnam", "landmark": "Near MVP Double Road", "pincode": "530017",
  "lat": 17.7448, "lng": 83.3392, "createdAt": "..." }
```
`tag`: `Home` | `School` | `Office` | `College` | `Hostel` | `Other`.

### Child
```json
{ "id": "chd_...", "name": "Aarav Pedapudi", "className": "5", "section": "B",
  "schoolName": "Sri Prakash Vidyaniketan", "schoolAddressId": "adr_...", "createdAt": "..." }
```

### Notification
```json
{ "id": "ntf_...", "title": "Partner assigned", "subtitle": "Ramesh Kumar (LBV-001) will pick up LB10001",
  "category": "order", "orderId": "LB10001", "unread": true, "createdAt": "..." }
```
`category`: `order` | `assignment` | `delivery` | `payout` | `chat` | `announcement`.

### Chat message
```json
{ "id": "msg_...", "orderId": "LB10001", "senderRole": "customer", "senderId": "cus_...", "senderName": "Hemani",
  "text": "Lunch box is ready at the gate", "sentAtMs": 1764917000000 }
```

---

## Realtime (Firebase)

### Firebase sign-in
Every successful `verify-otp` returns `firebaseToken` (a Firebase **custom token**, `uid` = customer id / partner id, claim `role`).
Apps must call `FirebaseAuth.instance.signInWithCustomToken(firebaseToken)` right after login. If the app starts with a stored session but `FirebaseAuth.instance.currentUser == null`, call `GET /{customer|partner}/auth/firebase-token` and sign in again. On logout call `FirebaseAuth.instance.signOut()`.

### Firestore (read-only from apps; all writes go through the REST API)
| Path | Who can read | Use |
|---|---|---|
| `orders/{orderId}` | the order's customer, the assigned partner | live status + `live` partner GPS |
| `orders` where `customerId == uid` | customer | live order list |
| `orders` where `partnerId == uid` | partner | live assignments / active trips |
| `orders/{orderId}/messages` (orderBy `sentAtMs`) | order's customer + partner | live chat |
| `notifications` where `userId == uid` | owner | live notification list |

Do **not** add `orderBy` + `where` on different fields in app queries (avoids composite indexes) — sort in memory.
Security rules: `backend/firestore.rules` (deploy with `firebase deploy --only firestore:rules`).

### Push notifications (FCM)
Register token after login and on token refresh: `POST /{customer|partner}/fcm-token`.
Backend sends `notification` + `data` with:
```json
{ "type": "order_update|assignment|chat|payout|announcement", "orderId": "LB10001", "status": "assigned" }
```
Android channel id **`lunchbox_alerts`** (importance high, default sound). Apps must create this channel.

### Admin realtime
Server-Sent Events: `GET /admin/events?token=<adminAccessToken>` — events (`event:` name, `data:` JSON):
`order.created`, `order.updated`, `partner.location`, `partner.updated`, `payout.requested`, `admin.notification`.

---

## Shared endpoints (customer or partner token)

| Method | Path | Body / Query | data |
|---|---|---|---|
| GET | `/locations/search?query=MVP` | — | `[{ placeId, label, area }]` (Google Places, biased to Visakhapatnam) |
| GET | `/locations/place/:placeId` | — | `{ placeId, label, area, lat, lng }` |
| GET | `/locations/reverse?lat=&lng=` | — | `{ label, area, pincode, lat, lng }` |
| GET | `/locations/directions?originLat=&originLng=&destLat=&destLng=` | — | `{ distanceKm, durationMinutes, points: [[lat,lng],...] }` (road route polyline) |
| GET | `/orders/:orderId/messages` | — | `Message[]` |
| POST | `/orders/:orderId/messages` | `{ "text": "..." }` | `Message` |
| POST | `/orders/:orderId/messages/read` | — | `{ "unreadCount": 0 }` |

Chat is allowed only for the order's customer and its assigned partner, and only while the order is `assigned`, `arriving_pickup` or `in_transit` (history stays readable).
**Masked calling was removed** — apps call the real number from `order.partner.phone` / `order.customerPhone` with `tel:`.

---

## PART 1 — Customer app

### Auth
| Method | Path | Body | data |
|---|---|---|---|
| POST | `/customer/auth/send-otp` | `{ "phone": "+91 98765 43210" }` | `{ phone, expiresInSeconds }` |
| POST | `/customer/auth/verify-otp` | `{ phone, otp, fcmToken? }` | `{ accessToken, refreshToken, firebaseToken, isNewUser, customer: Customer }` |
| POST | `/customer/auth/refresh` | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| GET | `/customer/auth/firebase-token` 🔒 | — | `{ firebaseToken }` |
| POST | `/customer/auth/logout` 🔒 | `{ fcmToken? }` | message only |

OTP: delivered by the configured OTP provider. **Current provider = `static`** (code from backend `.env` `OTP_STATIC_CODE`, currently `1234`). MSG91 will be plugged in later without app changes. OTP expires in 5 min, max 5 attempts.

### Profile
| Method | Path | Body | data |
|---|---|---|---|
| GET | `/customer/profile` | — | `Customer` |
| PUT | `/customer/profile` | `{ userName?, email? }` | `Customer` |
| POST | `/customer/profile/avatar` | multipart `avatar` (jpg/png/webp ≤ 5 MB) | `{ avatarUrl }` |

Phone number is the login identity and cannot be changed via profile.

### Saved addresses
| GET | `/customer/addresses` | — | `Address[]` |
|---|---|---|---|
| POST | `/customer/addresses` | `{ tag, label, secondaryInfo?, area, landmark?, pincode?, lat, lng }` | `Address` (201) |
| PUT | `/customer/addresses/:addressId` | same (partial ok) | `Address` |
| DELETE | `/customer/addresses/:addressId` | — | message `Address removed` |

### Children (school & child details)
| GET | `/customer/children` | — | `Child[]` |
|---|---|---|---|
| POST | `/customer/children` | `{ name, className, section?, schoolName, schoolAddressId? }` | `Child` (201) |
| PUT | `/customer/children/:childId` | partial | `Child` |
| DELETE | `/customer/children/:childId` | — | message |

### Fare estimate
`POST /customer/bookings/estimate` — `{ pickupLat, pickupLng, dropLat, dropLng, boxCount, dabbaType }`
→ `{ distanceKm, estimatedMinutes, fareEstimate, planType, fareBreakdown: { baseFare, distanceSurcharge, boxCount } }`
(Uses Google Distance Matrix road distance; pricing comes from admin-managed settings.)

### Orders
| Method | Path | Body / Query | data |
|---|---|---|---|
| POST | `/customer/orders` | see below | `Order` + `pickupOtp`, `dropOtp` (201) |
| GET | `/customer/orders?status=all` | `all` \| `active` \| `completed` \| `cancelled` | `Order[]` (newest first) |
| GET | `/customer/orders/:orderId` | — | `Order` + `pickupOtp`, `dropOtp` |
| POST | `/customer/orders/:orderId/cancel` | `{ reason }` | message `Booking cancelled` |
| POST | `/customer/orders/:orderId/rate` | `{ rating: 1-5, comment? }` | message `Rating submitted` (only when delivered, once) |

Create order body:
```json
{
  "pickupAddress": { "label": "Home", "area": "Sector 4, MVP Colony", "landmark": "", "lat": 17.7413, "lng": 83.3340 },
  "dropAddress":   { "label": "Sri Prakash School", "area": "Main Gate", "landmark": "", "lat": 17.7448, "lng": 83.3392 },
  "dabbaType": "School Lunch Box",
  "weightKg": 1.0,
  "boxCount": 1,
  "childId": "chd_...",
  "recipientName": "Aarav Pedapudi",
  "recipientPhone": "+91 98765 43210",
  "classroomNote": "Class 5B · Main School Gate",
  "dropTag": "School",
  "timeSlot": "Ready Now",
  "paymentMethod": "Cash on Delivery",
  "paymentCollectionPoint": "Pickup"
}
```
`active` = pending, confirmed, assigned, arriving_pickup, in_transit. `completed` = delivered.

### Notifications
| POST | `/customer/fcm-token` | `{ fcmToken, platform }` | `{ registered: true }` |
|---|---|---|---|
| GET | `/customer/notifications` | — | `Notification[]` (newest first) |
| PATCH | `/customer/notifications/:id/read` | — | `{ id, unread: false }` |
| PATCH | `/customer/notifications/read-all` | — | `{ unreadCount: 0 }` |

---

## PART 2 — Delivery partner app

Partners are **created by the admin**. Logging in with an unknown phone returns `PARTNER_NOT_REGISTERED`; a deactivated partner gets `PARTNER_INACTIVE`.

### Auth
| POST | `/partner/auth/send-otp` | `{ phone }` | `{ phone, expiresInSeconds }` |
|---|---|---|---|
| POST | `/partner/auth/verify-otp` | `{ phone, otp, fcmToken? }` | `{ accessToken, refreshToken, firebaseToken, partner: Partner }` |
| POST | `/partner/auth/refresh` | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| GET | `/partner/auth/firebase-token` 🔒 | — | `{ firebaseToken }` |
| POST | `/partner/auth/logout` 🔒 | `{ fcmToken? }` | message |

### Profile
| GET | `/partner/profile` | — | `Partner` + `{ todayPickups, todayDeliveries, todayEarnings, totalDeliveries }` |
|---|---|---|---|
| PUT | `/partner/profile` | `{ partnerName?, email?, upiId? }` | `Partner` |
| POST | `/partner/profile/avatar` | multipart `avatar` | `{ avatarUrl }` |

### Dashboard, duty, GPS
`GET /partner/dashboard` →
```json
{
  "isOnDuty": true, "zone": "MVP Colony", "rating": 4.8,
  "todayPickups": 3, "todayDeliveries": 2, "todayEarnings": 370,
  "demandZones": [{ "id": "zon_...", "name": "MVP Colony", "lat": 17.74, "lng": 83.33, "radiusMeters": 700 }],
  "newAssignments": [Order],      // status == assigned (must accept)
  "activeOrders": [Order]         // arriving_pickup | in_transit
}
```
| PATCH | `/partner/duty-status` | `{ isOnDuty, lat?, lng? }` | `{ isOnDuty }` (message `You are now On Duty` / `Off Duty`; cannot go off duty with active orders → `INVALID_ORDER_STATE`) |
|---|---|---|---|
| POST | `/partner/location` | `{ orderId?, lat, lng, etaMinutes?, remainingKm? }` | `{}` — call every 3–5 s while on an active trip, every ~30 s while on duty |

### Orders
| Method | Path | Body | data |
|---|---|---|---|
| GET | `/partner/orders/present` | — | `{ newAssignments: Order[], activeOrders: Order[] }` |
| GET | `/partner/orders/:orderId` | — | `Order` |
| POST | `/partner/orders/:orderId/accept` | `{}` | `{ orderId, status: "arriving_pickup" }` — **there is no reject endpoint** |
| POST | `/partner/orders/:orderId/verify-pickup` | `{ otp, boxCount }` | `{ orderId, status: "in_transit", todayPickups }` (`BOX_COUNT_MISMATCH` if boxCount ≠ order.boxCount) |
| POST | `/partner/orders/:orderId/complete-delivery` | `{ otp, handedOverTo, lat, lng }` | `{ orderId, status: "delivered", handedOverTo, earnedAmount, todayDeliveries, todayEarnings, deliveredAt }` |
| GET | `/partner/orders/history?type=completed` | `completed` \| `payouts` | completed → `Order[]` (delivered, newest first); payouts → `Payout[]` |

### Earnings & payouts
`GET /partner/earnings?period=today` (`today` | `week` | `month`) →
```json
{
  "period": "today", "totalEarnings": 370, "deliveriesCompleted": 2, "rating": 4.8, "upiId": "ramesh@oksbi",
  "availableBalance": 1250, "totalWithdrawn": 3000, "pendingWithdrawals": 0,
  "weeklyGrowthPercent": 12,
  "weeklyActivity": [{ "day": "Mon", "date": "2026-11-30", "amount": 520, "deliveries": 3, "ratio": 0.62, "isToday": false }]
}
```
`weeklyActivity` = last 7 days (IST) ending today; `ratio` = amount / max amount of the 7 days. `weeklyGrowthPercent` = last 7 days vs the previous 7 days (0 when there is no previous data).

`POST /partner/payouts/withdraw` — `{ amount, upiId }` → `Payout` (message `₹640 payout requested`). Fails with `INSUFFICIENT_BALANCE` if amount > availableBalance. Admin settles it manually (UPI transfer) and marks it `credited`.

`Payout`: `{ payoutId, partnerId, partnerName, partnerCode, amount, upiId, status: "processing"|"credited"|"failed", referenceId, note, createdAt, updatedAt }`

### Notifications
Same as customer under `/partner/...`: `POST /partner/fcm-token`, `GET /partner/notifications`, `PATCH /partner/notifications/:id/read`, `PATCH /partner/notifications/read-all`.

---

## PART 3 — Admin panel

Admin credentials come from backend `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`).

| Method | Path | Body / Query | data |
|---|---|---|---|
| POST | `/admin/auth/login` | `{ email, password }` | `{ accessToken, admin: { id, name, email, role } }` |
| GET | `/admin/auth/me` | — | `{ id, name, email, role }` |
| GET | `/admin/dashboard` | — | see below |
| GET | `/admin/orders` | `?status=all|pending|confirmed|assigned|arriving_pickup|in_transit|delivered|cancelled&search=&date=YYYY-MM-DD` | `Order[]` |
| GET | `/admin/orders/:orderId` | — | `Order` + `{ customer: Customer, messages: Message[] }` |
| PATCH | `/admin/orders/:orderId/packing` | `{ verified: true, notes? }` | `Order` (pending → confirmed) |
| POST | `/admin/orders/assign` | `{ orderIds: ["LB10001", ...], partnerId }` | `{ assigned: Order[] }` (orders must be pending / confirmed / assigned-but-not-accepted; partner must be active + on duty) |
| POST | `/admin/orders/:orderId/cancel` | `{ reason }` | `Order` |
| GET | `/admin/customers` | `?search=` | `Customer[]` |
| GET | `/admin/customers/:customerId` | — | `Customer` + `{ addresses, children, orders }` |
| GET | `/admin/partners` | `?search=&availability=all|on_duty|off_duty|inactive` | `Partner[]` + `{ activeOrderCount, todayDeliveries, todayEarnings }` each |
| POST | `/admin/partners` | `{ partnerName, phone, email?, zone, vehicleType, vehicleNumber, upiId? }` | `Partner` (201) |
| PUT | `/admin/partners/:partnerId` | partial of the above | `Partner` |
| PATCH | `/admin/partners/:partnerId/status` | `{ isActive }` | `Partner` |
| DELETE | `/admin/partners/:partnerId` | — | message (fails with `INVALID_ORDER_STATE` if the partner has active orders) |
| GET | `/admin/payouts` | `?status=all|processing|credited|failed` | `Payout[]` |
| PATCH | `/admin/payouts/:payoutId` | `{ status: "credited"|"failed", referenceId?, note? }` | `Payout` |
| GET | `/admin/zones` | — | `Zone[]` |
| POST | `/admin/zones` | `{ name, lat, lng, radiusMeters }` | `Zone` |
| PUT | `/admin/zones/:zoneId` | partial | `Zone` |
| DELETE | `/admin/zones/:zoneId` | — | message |
| GET | `/admin/settings/pricing` | — | `Pricing` |
| PUT | `/admin/settings/pricing` | `Pricing` (partial) | `Pricing` |
| GET | `/admin/notifications` | — | `AdminNotification[]` (newest 100) |
| PATCH | `/admin/notifications/read-all` | — | `{ unreadCount: 0 }` |
| POST | `/admin/notifications/broadcast` | `{ target: "customers"|"partners"|"all", title, subtitle }` | `{ sentCount }` |
| GET | `/admin/events?token=` | SSE | see Admin realtime |

Dashboard data:
```json
{
  "kpis": { "totalOrders": 0, "todayOrders": 0, "pendingOrders": 0, "activeOrders": 0, "deliveredToday": 0,
            "totalCustomers": 0, "totalPartners": 0, "onDutyPartners": 0, "revenueToday": 0, "revenueTotal": 0,
            "pendingPayoutsAmount": 0 },
  "statusCounts": { "pending": 0, "confirmed": 0, "assigned": 0, "arriving_pickup": 0, "in_transit": 0, "delivered": 0, "cancelled": 0 },
  "last7Days": [{ "date": "2026-11-29", "day": "Sat", "orders": 0, "delivered": 0, "revenue": 0 }],
  "schoolBatches": [{ "dropLabel": "Sri Prakash Vidyaniketan", "lat": 17.74, "lng": 83.33, "orderCount": 4, "boxCount": 9, "orderIds": ["LB10001"] }],
  "recentOrders": [Order],
  "onDutyPartners": [Partner + { activeOrderCount }]
}
```
`schoolBatches` groups today's unassigned (`pending` + `confirmed`) orders by drop location so the admin can batch-assign a school to one partner.

`Zone`: `{ id, name, lat, lng, radiusMeters, createdAt }`
`Pricing`: `{ monthlyFarePerBox, officeMonthlyFarePerBox, includedKm, perKmSurcharge, partnerBasePerOrder, partnerPerKm, partnerPerBox, updatedAt }`
`AdminNotification`: `{ id, title, subtitle, category, orderId, unread, createdAt }`

---

## Removed from v1 (do not call)
- `POST /orders/:orderId/masked-call` (customer & partner) — no telephony provider; use direct `tel:` calls.
- `POST /partner/orders/:orderId/verify-pickup-otp` → renamed **`verify-pickup`** (now also verifies box count).
- `POST /partner/orders/:orderId/complete-delivery` now **requires the drop `otp`**.
- Partner self-accepting unassigned orders — orders reach partners only through admin assignment.
- `PUT /customer/profile` `phone` field, `/admin/locations`, `/admin/partners/:id/duty`.
