# 🎤 KickVoixe Backend

> API profesional para **KickVoixe** — Plataforma de voces IA para streamers de Kick.com  
> Node.js + Express + MongoDB + Stripe + Fish Audio + Socket.io

[![Node](https://img.shields.io/badge/node-18+-green.svg)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

---

## ⚡ Quick Start

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar env
cp .env.example .env
# Edita .env con tus valores mínimos:
# - MONGODB_URI
# - JWT_SECRET (32+ chars)
# - JWT_REFRESH_SECRET (32+ chars)

# 3. Arrancar MongoDB (Docker)
docker run -d -p 27017:27017 --name kv-mongo mongo:6

# 4. Run
npm run dev
```

🎉 **Listo en `http://localhost:3000`** — verifica con `GET /health`

---

## 📦 ¿Qué incluye?

### 🔐 Auth completo
- ✅ JWT con access (7d) + refresh (30d) tokens
- ✅ Bcrypt para passwords (12 rounds)
- ✅ **Kick OAuth con PKCE flow**
- ✅ Reset password con tokens hashedos
- ✅ Email verification ready

### 🎤 Voices (Voice Cloning)
- ✅ Upload de audio (multer, 25MB max)
- ✅ Training async con **Fish Audio API**
- ✅ Storage en **Firebase**
- ✅ Catálogo público con búsqueda full-text
- ✅ Likes, views, downloads tracking
- ✅ Polling de status (webhooks-ready)

### 🔊 TTS Engine
- ✅ Generación con configuración (speed, pitch, emotion)
- ✅ Streaming para baja latencia
- ✅ Logs completos para analytics
- ✅ Rate limiting por plan
- ✅ Plan limits enforced

### 💳 Payments (Stripe)
- ✅ 3 planes: Free, Pro Voces ($1/mes), Pro Design ($20/año)
- ✅ Checkout sessions
- ✅ Webhooks con verificación de firma
- ✅ Trial period (7 días)
- ✅ Cancelación + reactivación
- ✅ Billing portal
- ✅ Invoice history

### 🔌 Real-time (Socket.io)
- ✅ Voice training progress
- ✅ TTS ready notifications (para OBS browser source)
- ✅ Kick events (chat, donations, subs)
- ✅ Autenticación con JWT
- ✅ Rooms por user/voice/channel

### 🛡️ Seguridad
- ✅ Helmet headers
- ✅ CORS configurable
- ✅ Rate limiting (4 niveles)
- ✅ express-validator en todos los inputs
- ✅ AES-256-GCM para Kick tokens en BD
- ✅ Custom error classes con códigos HTTP
- ✅ Logging estructurado (Pino)

### 🧪 Testing
- ✅ Jest + Supertest
- ✅ MongoDB Memory Server
- ✅ 3 test suites (auth, voices, payments)

### 🐳 DevOps
- ✅ Dockerfile production-ready
- ✅ docker-compose.yml (api + mongo + redis)
- ✅ Graceful shutdown (SIGTERM/SIGINT)
- ✅ Health check con métricas
- ✅ Auto-reconnect MongoDB

---

## 📡 API Endpoints (26 total)

| Categoría | Endpoints |
|-----------|-----------|
| **Auth** | signup, login, refresh, logout, kick/authorize, kick/callback, forgot-password, reset-password, me |
| **Users** | profile (GET/PUT), settings, stats, disconnect/:provider, public profile, delete account |
| **Voices** | catalog, search, mine, create, get, status, update, delete, publish, like |
| **TTS** | generate, stream, status, logs, stats, delete log |
| **Payments** | plans, checkout, subscribe, subscription (GET/PUT), cancel, reactivate, invoices, portal, webhook |

Ver `API_SPEC.md` para documentación completa con request/response examples.

---

## 📁 Estructura del Proyecto

```
kickvoixe-backend/
├── src/
│   ├── server.js                    # Entry point
│   ├── config/
│   │   ├── constants.js             # Plans, limits, enums
│   │   ├── database.js              # MongoDB connection
│   │   └── environment.js           # Env validation
│   ├── middleware/
│   │   ├── auth.js                  # JWT + role checks
│   │   ├── errorHandler.js          # Global error handler
│   │   ├── rateLimits.js            # Rate limiting
│   │   └── validation.js            # express-validator
│   ├── models/
│   │   ├── User.js                  # User schema (bcrypt, virtuals)
│   │   ├── Voice.js                 # Voice schema (full-text search)
│   │   ├── Subscription.js          # Stripe subscriptions
│   │   └── TtsLog.js                # TTS logs + analytics
│   ├── services/
│   │   ├── kickOAuthService.js      # Kick OAuth PKCE flow
│   │   ├── fishAudioService.js      # TTS + voice cloning
│   │   ├── stripeService.js         # Payments
│   │   ├── storageService.js        # Firebase Storage
│   │   └── emailService.js          # SendGrid emails
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── usersController.js
│   │   ├── voicesController.js
│   │   ├── ttsController.js
│   │   └── paymentsController.js
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── users.routes.js
│   │   ├── voices.routes.js
│   │   ├── tts.routes.js
│   │   └── payments.routes.js
│   ├── utils/
│   │   ├── logger.js                # Pino
│   │   ├── jwt.js                   # Token gen/verify
│   │   ├── encryption.js            # AES-256-GCM + PKCE
│   │   └── helpers.js               # Errors + helpers
│   └── websocket/
│       └── socketHandler.js         # Socket.io real-time
├── tests/
│   ├── auth.test.js
│   ├── voices.test.js
│   └── payments.test.js
├── .env.example
├── .gitignore
├── Dockerfile
├── docker-compose.yml
├── package.json
├── README.md                        # Este archivo
├── API_SPEC.md                      # Documentación de endpoints
└── SETUP_GUIDE.md                   # Guía paso a paso
```

---

## 🚀 Scripts NPM

```bash
npm start              # Producción
npm run dev            # Development con nodemon
npm test               # Todos los tests
npm run test:watch     # Tests en watch mode
npm run lint           # ESLint
npm run syntax-check   # Verificar sintaxis
```

---

## 🌍 Variables de Entorno

Ver `.env.example` para el archivo completo.

### Mínimas para arrancar:
```env
NODE_ENV=development
PORT=3000
MONGODB_URI=mongodb://localhost:27017/kickvoixe
JWT_SECRET=cambia_a_un_secret_de_32_caracteres_minimo_aqui
JWT_REFRESH_SECRET=otro_secret_diferente_de_32_caracteres_aqui
FRONTEND_URL=http://localhost:5173
```

### Para features completos:
```env
KICK_CLIENT_ID=xxx
KICK_CLIENT_SECRET=xxx
STRIPE_SECRET_KEY=sk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
FISH_AUDIO_API_KEY=xxx
FIREBASE_PROJECT_ID=xxx
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n..."
FIREBASE_CLIENT_EMAIL=xxx
SENDGRID_API_KEY=SG.xxx
```

---

## 🐳 Docker

```bash
# Levantar todo (api + mongo + redis)
docker-compose up -d

# Logs
docker-compose logs -f api

# Stop
docker-compose down
```

---

## 🚢 Deployment

### Recomendaciones:
- **Railway** (más fácil, ~5 min): https://railway.app
- **Render** (gratis tier): https://render.com
- **DigitalOcean App Platform**: https://digitalocean.com/products/app-platform

Ver `SETUP_GUIDE.md` → sección "Deployment Producción"

### Production Checklist:
- [ ] `NODE_ENV=production`
- [ ] JWT secrets de 64+ caracteres
- [ ] MongoDB con auth + SSL
- [ ] Stripe en Live Mode
- [ ] HTTPS habilitado
- [ ] Webhooks configurados
- [ ] Sentry / DataDog para monitoring
- [ ] Backups automáticos de MongoDB

---

## 🧪 Testing

```bash
npm test
```

**Coverage actual:**
- Models (User, Voice): hooks, methods, virtuals
- Auth: bcrypt, JWT, encryption
- Helpers: pagination, sanitization, errors
- Constants: plan limits

---

## 📊 Stack Técnico

| Categoría | Tecnología |
|-----------|------------|
| Runtime | Node.js 18+ |
| Framework | Express 4.18 |
| Database | MongoDB 7 (Mongoose 7.5) |
| Auth | JWT + Kick OAuth (PKCE) |
| Payments | Stripe |
| TTS | Fish Audio API |
| Storage | Firebase Admin SDK |
| Email | SendGrid |
| Real-time | Socket.io 4.7 |
| Cache | Redis 4.6 (opcional) |
| Validation | express-validator |
| Rate limiting | express-rate-limit |
| Security | Helmet + CORS + bcrypt + AES-256 |
| Logging | Pino (structured) |
| File upload | Multer |
| Testing | Jest + Supertest + MongoDB Memory Server |
| DevOps | Docker + docker-compose |

---

## 🎯 Roadmap

**v1.0 (Actual):** ✅ Core MVP
- Auth + Voices + TTS + Payments + Real-time

**v1.1 (Próximo):**
- [ ] OBS Browser Source integration
- [ ] Chat command parser (`!tts mensaje`)
- [ ] Discord OAuth + integration
- [ ] Voice marketplace (community uploads)
- [ ] Bulk TTS API (para batch processing)

**v1.2:**
- [ ] Multi-idioma TTS automático
- [ ] Voice transformation (effects)
- [ ] Webhook system para integraciones
- [ ] Analytics dashboard avanzado
- [ ] Spanish/English/Portuguese full support

---

## 📞 Recursos

- **Setup Guide**: `SETUP_GUIDE.md`
- **API Spec**: `API_SPEC.md`
- **Arquitectura**: `BACKEND_ARQUITECTURA.md` (carpeta padre)
- **Frontend**: kickvoixe.html, auth.html, dashboard.html (carpeta padre)

---

## 📝 License

MIT © 2026 KEVPX

---

**¿Listo para lanzar? 🚀**

1. `npm install`
2. Configurar `.env`
3. `npm run dev`
4. **¡A producir voces IA para Kick streamers!** 💚
