# 📡 KickVoixe API - Especificación Completa

## Base URL
```
Development:  http://localhost:3000
Production:   https://api.kickvoixe.dev
```

## Authentication

Todos los endpoints protegidos requieren JWT Bearer token:

```
Authorization: Bearer <accessToken>
```

Los tokens se obtienen vía `/auth/signup` o `/auth/login`.

---

## 📋 Endpoints

### 🔐 AUTH

#### `POST /auth/signup`
Crear nueva cuenta.

**Body:**
```json
{
  "email": "user@example.com",
  "username": "myusername",
  "password": "MySecurePass123"
}
```

**Validación:**
- Email: formato válido
- Username: 3-30 chars, alfanumérico + underscore
- Password: 8+ chars, mayúscula, minúscula, número

**Response 201:**
```json
{
  "success": true,
  "data": {
    "user": { "_id": "...", "email": "...", "username": "...", "plan": "free" },
    "accessToken": "eyJ...",
    "refreshToken": "eyJ..."
  }
}
```

---

#### `POST /auth/login`
Iniciar sesión.

**Body:**
```json
{ "email": "user@example.com", "password": "MySecurePass123" }
```

**Response 200:** Igual que signup.

---

#### `POST /auth/refresh`
Renovar access token.

**Body:**
```json
{ "refreshToken": "eyJ..." }
```

**Response 200:**
```json
{
  "success": true,
  "data": { "accessToken": "eyJ...", "refreshToken": "eyJ..." }
}
```

---

#### `GET /auth/kick/authorize`
Iniciar OAuth flow de Kick.

**Response 200:**
```json
{
  "success": true,
  "data": { "url": "https://id.kick.com/oauth/authorize?...", "state": "..." }
}
```

El frontend debe redirigir al `url`.

---

#### `GET /auth/kick/callback?code=...&state=...`
Callback automático de Kick OAuth.

**Redirige a:** `${FRONTEND_URL}/dashboard.html#accessToken=...&refreshToken=...`

---

#### `POST /auth/forgot-password`
Solicitar reset de contraseña.

**Body:** `{ "email": "user@example.com" }`

**Response 200:** `{ "success": true, "data": { "message": "If the email exists..." } }`

---

#### `POST /auth/reset-password`
Resetear contraseña con token.

**Body:** `{ "token": "abc123...", "newPassword": "NewPass123" }`

---

#### `GET /auth/me` 🔒
Obtener info del user autenticado.

**Response 200:** `{ "success": true, "data": { "user": {...} } }`

---

### 👤 USERS

#### `GET /users/profile` 🔒
Obtener mi perfil completo.

#### `PUT /users/profile` 🔒
Actualizar perfil.

**Body:**
```json
{
  "displayName": "Kevin",
  "bio": "Stream de KickVoixe...",
  "avatar": "https://...",
  "preferredLanguage": "es"
}
```

#### `PUT /users/settings` 🔒
Actualizar preferencias (streamMode, etc).

#### `GET /users/stats` 🔒
Stats agregadas del user.

**Response 200:**
```json
{
  "stats": {
    "voicesCreated": 5,
    "voicesLimit": 30,
    "voicesRemaining": 25,
    "ttsMessages": 142,
    "ttsCompleted": 138,
    "ttsFailed": 4,
    "totalAudioMinutes": 23,
    "plan": "free",
    "memberSince": "2026-01-15T..."
  }
}
```

#### `GET /users/:userId`
Perfil público de cualquier user.

#### `POST /users/disconnect/:provider` 🔒
Desconectar OAuth (kick, discord, twitch).

#### `DELETE /users/me` 🔒
Eliminar cuenta.

**Body:** `{ "password": "..." }` (requerido si tiene password)

---

### 🎤 VOICES

#### `GET /voices/catalog`
Catálogo público de voces.

**Query params:**
- `page`: número de página (default: 1)
- `limit`: items por página (default: 20, max: 100)
- `sort`: `popular | trending | newest | oldest | name`
- `category`: `clone | custom | community`
- `language`: `es | en | pt | fr | de | it`

#### `GET /voices/catalog/search?q=...`
Buscar en catálogo.

#### `GET /voices` 🔒
Mis voces (paginated).

#### `POST /voices` 🔒
Crear nueva voz (con upload de audio).

**Content-Type:** `multipart/form-data`

**Fields:**
- `audio`: archivo .mp3/.wav/.ogg/.m4a (max 25MB)
- `name`: nombre de la voz
- `description`: descripción
- `language`: idioma
- `category`: clone/custom/community
- `tags`: array de tags
- `isPublic`: boolean

**Plan limits:**
- Free: 30 voces total
- Pro: ilimitadas

**Response 201:**
```json
{
  "voice": {
    "_id": "...",
    "name": "Mi Voz",
    "trainingStatus": "training",
    "trainingProgress": 0
  }
}
```

El training es async. Usar `/voices/:id/status` para checkear progreso.

#### `GET /voices/:id`
Detalles de voz (público si `isPublic`, sino solo el owner).

#### `GET /voices/:id/status` 🔒
Estado del training (`pending | training | ready | failed`).

#### `PUT /voices/:id` 🔒
Actualizar voz (name, description, tags, isPublic, defaultSettings).

#### `DELETE /voices/:id` 🔒
Eliminar voz (limpia Fish Audio + Storage).

#### `POST /voices/:id/publish` 🔒
Publicar al catálogo público (requiere `trainingStatus: ready`).

#### `POST /voices/:id/like` 🔒
Like/unlike voz pública.

---

### 🔊 TTS

#### `POST /tts/generate` 🔒
Generar audio TTS.

**Body:**
```json
{
  "voiceId": "...",
  "text": "Hola, este es un mensaje",
  "speed": 1.0,
  "pitch": 0,
  "emotion": "neutral",
  "source": "dashboard"
}
```

**Validación:**
- text: 1-1000 chars (free: max 500)
- speed: 0.5 - 2.0
- pitch: -12 a 12
- emotion: neutral/happy/sad/angry/excited

**Response 200:**
```json
{
  "audioUrl": "https://storage.googleapis.com/...",
  "duration": 5,
  "ttsId": "...",
  "voiceName": "Mi Voz"
}
```

#### `POST /tts/stream` 🔒
TTS con streaming (baja latencia). Retorna audio/mpeg stream.

#### `GET /tts/status/:jobId` 🔒
Estado de un job de TTS.

#### `GET /tts/logs` 🔒
Historial de TTS (paginated).

**Query:**
- `status`: queued/processing/completed/failed
- `voiceId`: filtrar por voz

#### `GET /tts/stats` 🔒
Stats agregadas de TTS.

#### `DELETE /tts/logs/:id` 🔒
Eliminar log y audio asociado.

---

### 💳 PAYMENTS

#### `GET /payments/plans`
Listar planes disponibles.

**Response:**
```json
{
  "plans": [
    {
      "id": "free",
      "name": "Free",
      "price": 0,
      "interval": "month",
      "features": { "voices": 30, "voiceCloning": false, ... }
    },
    {
      "id": "pro_voices",
      "name": "Pro Voces",
      "price": 1,
      "interval": "month",
      "features": { "voices": "Ilimitadas", "voiceCloning": true, ... },
      "popular": true
    },
    {
      "id": "pro_design",
      "name": "Pro Design",
      "price": 20,
      "interval": "year",
      "features": { "designPanel": true, "overlayTemplates": 5, ... }
    }
  ]
}
```

#### `POST /payments/checkout` 🔒
Crear Stripe Checkout Session.

**Body:**
```json
{
  "planId": "pro_voices",
  "successUrl": "...",
  "cancelUrl": "..."
}
```

**Response:**
```json
{
  "sessionId": "cs_test_...",
  "url": "https://checkout.stripe.com/..."
}
```

Redirigir al `url` para completar pago.

#### `POST /payments/subscribe` 🔒
Crear subscription directa.

**Body:**
```json
{ "planId": "pro_voices", "paymentMethodId": "pm_..." }
```

#### `GET /payments/subscription` 🔒
Mi subscription actual.

#### `PUT /payments/subscription` 🔒
Cambiar plan.

**Body:** `{ "newPlanId": "pro_design" }`

#### `POST /payments/cancel` 🔒
Cancelar al final del periodo.

#### `POST /payments/reactivate` 🔒
Reactivar subscription cancelada.

#### `GET /payments/invoices` 🔒
Listar invoices.

#### `GET /payments/portal` 🔒
URL del Stripe Billing Portal.

#### `POST /payments/webhook`
Webhook de Stripe (raw body, sin auth).

Eventos manejados:
- `customer.subscription.created/updated`
- `customer.subscription.deleted`
- `invoice.payment_succeeded/failed`
- `checkout.session.completed`

---

## ❌ Error Responses

Todas las respuestas de error tienen formato consistente:

```json
{
  "success": false,
  "error": {
    "message": "Email already registered",
    "code": "CONFLICT",
    "details": [...]  // opcional
  }
}
```

### Códigos HTTP:
- `400` - Bad Request (validación)
- `401` - Unauthorized (sin token / token inválido)
- `403` - Forbidden (no autorizado para esa acción)
- `404` - Not Found
- `409` - Conflict (duplicado)
- `422` - Validation Error
- `429` - Too Many Requests (rate limit)
- `500` - Server Error

---

## 🚦 Rate Limits

| Endpoint | Window | Max Requests |
|----------|--------|--------------|
| `/auth/*` | 5 min | 10 |
| `/tts/generate` | 1 min | 30 (free) / ∞ (pro) |
| `/voices` POST | 1 hora | 5 |
| Default | 15 min | 100 |

Headers de rate limit:
- `RateLimit-Limit`
- `RateLimit-Remaining`
- `RateLimit-Reset`

---

## 🔒 Security

- **JWT** con expiración 7d (access) + 30d (refresh)
- **Bcrypt** rounds=12 para passwords
- **AES-256-GCM** para Kick OAuth tokens en BD
- **PKCE** flow para OAuth
- **Helmet** headers
- **CORS** configurable por env
- **express-validator** en todos los inputs
- **Multer** con file type validation + size limits

---

## 📦 Schema Models

### User
```js
{
  email, username, passwordHash,
  kickId, kickUsername, kickAccessToken (encrypted),
  displayName, avatar, bio,
  plan, stripeCustomerId, subscriptionId, subscriptionStatus,
  voicesCreatedThisMonth, messagesThisMonth,
  streamMode, preferredLanguage,
  connectedAccounts: { discord, twitch },
  isVerified, isBanned, lastLogin, loginCount
}
```

### Voice
```js
{
  userId, name, description, category, language, tags,
  originalAudioUrl, originalAudioDuration,
  trainingStatus, trainingProgress, fishAudioModelId,
  isPublic, isNSFW, isFeatured,
  downloads, likes, usageCount, views, likedBy[],
  defaultSettings: { speed, pitch, emotion },
  rating: { average, count }
}
```

### Subscription
```js
{
  userId, stripeSubscriptionId, stripeCustomerId,
  plan, status,
  currentPeriodStart, currentPeriodEnd, trialEnd,
  amount, currency, interval,
  cancelAtPeriodEnd, invoiceHistory[]
}
```

### TtsLog
```js
{
  userId, voiceId, text, textLength,
  settings: { speed, pitch, emotion, language },
  audioUrl, audioDuration, audioSizeKB,
  status, fishAudioJobId,
  queuedAt, startedAt, completedAt, processingTimeMs,
  source, metadata, creditsCost
}
```
