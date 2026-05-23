# 🚀 KickVoixe Backend - Setup Guide

Guía completa para correr el backend en local y producción.

## 📋 Requisitos Previos

### Software:
- **Node.js 18+** ([download](https://nodejs.org))
- **MongoDB 6+** local o **MongoDB Atlas** (gratis: https://mongodb.com/atlas)
- **Redis** (opcional, mejora performance): https://redis.io/download
- **Git**

### Cuentas necesarias:
1. **Kick Developer Account** - https://kick.com/developer
2. **Stripe** - https://stripe.com (gratis hasta primera venta)
3. **Fish Audio** - https://fish.audio (TTS API)
4. **Firebase** - https://firebase.google.com (Storage, gratis)
5. **SendGrid** - https://sendgrid.com (100 emails/día gratis)

---

## 🏗️ Setup Local (15 minutos)

### 1. Clonar e instalar
```bash
cd kickvoixe-backend
npm install
```

### 2. Configurar variables de entorno

```bash
cp .env.example .env
```

Editar `.env` con tus valores:

```env
# REQUERIDOS para arrancar
NODE_ENV=development
PORT=3000
MONGODB_URI=mongodb://localhost:27017/kickvoixe
JWT_SECRET=cambia_esto_a_un_secret_de_al_menos_32_caracteres
JWT_REFRESH_SECRET=otro_secret_diferente_de_32_caracteres_minimo
FRONTEND_URL=http://localhost:5173

# OPCIONAL (puedes dejar vacío para empezar)
KICK_CLIENT_ID=
KICK_CLIENT_SECRET=
STRIPE_SECRET_KEY=
FISH_AUDIO_API_KEY=
FIREBASE_PROJECT_ID=
SENDGRID_API_KEY=
```

> 💡 **Tip**: Para generar JWT secrets seguros: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`

### 3. Arrancar MongoDB

**Opción A: Docker** (recomendado)
```bash
docker run -d --name kickvoixe-mongo -p 27017:27017 mongo:6
```

**Opción B: Local install**
```bash
# macOS
brew install mongodb-community
brew services start mongodb-community

# Linux
sudo apt install mongodb
sudo systemctl start mongodb

# Windows: Descargar de mongodb.com
```

**Opción C: MongoDB Atlas (cloud, gratis)**
1. Ir a https://cloud.mongodb.com
2. Crear cluster gratis (M0)
3. Copiar connection string a `MONGODB_URI`

### 4. Arrancar el servidor

```bash
npm run dev
```

Si todo va bien verás:
```
✅ MongoDB Connected: localhost
🚀 KickVoixe API running on port 3000
🌍 Environment: development
```

### 5. Verificar

```bash
curl http://localhost:3000/health
```

Respuesta esperada:
```json
{
  "status": "ok",
  "timestamp": "...",
  "uptime": 5.2,
  "database": "connected"
}
```

---

## 🧪 Tests

```bash
# Todos los tests
npm test

# Watch mode (re-ejecuta al cambiar archivos)
npm run test:watch

# Solo syntax check
npm run syntax-check
```

---

## 🔌 Configurar Servicios Externos

### Kick OAuth

1. Crear app en https://kick.com/settings/developer
2. Configurar redirect URI: `http://localhost:3000/auth/kick/callback`
3. Copiar Client ID y Secret a `.env`:

```env
KICK_CLIENT_ID=tu_client_id
KICK_CLIENT_SECRET=tu_client_secret
KICK_REDIRECT_URI=http://localhost:3000/auth/kick/callback
```

### Stripe

1. Cuenta en https://stripe.com (Test Mode)
2. Dashboard → API Keys → Copiar `Secret Key`
3. Crear productos y precios:
   - Pro Voces: $1/mes
   - Pro Design: $20/año
4. Copiar Price IDs a `src/config/constants.js`:

```js
PLAN_LIMITS: {
  pro_voices: { ..., stripePriceId: 'price_xxx' },
  pro_design: { ..., stripePriceId: 'price_yyy' }
}
```

5. Configurar webhook:
   ```bash
   # Local: usar Stripe CLI
   stripe listen --forward-to localhost:3000/payments/webhook
   ```

```env
STRIPE_SECRET_KEY=sk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
```

### Fish Audio

1. Cuenta en https://fish.audio
2. Settings → API → Generate API Key

```env
FISH_AUDIO_API_KEY=fa_xxx
FISH_AUDIO_API_URL=https://api.fish-audio.com
```

### Firebase Storage

1. Crear proyecto en https://console.firebase.google.com
2. Project Settings → Service Accounts → Generate Private Key
3. Descargar JSON y copiar campos:

```env
FIREBASE_PROJECT_ID=tu-proyecto-id
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
FIREBASE_CLIENT_EMAIL=firebase@tu-proyecto.iam.gserviceaccount.com
```

4. Storage → Rules (permitir lectura pública):
```
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} {
      allow read: if true;
      allow write: if false; // Solo backend escribe
    }
  }
}
```

### SendGrid

1. Cuenta en https://sendgrid.com
2. Settings → API Keys → Create
3. Settings → Sender Authentication → Verificar dominio

```env
SENDGRID_API_KEY=SG.xxx
SENDGRID_FROM_EMAIL=noreply@kickvoixe.dev
```

---

## 🐳 Docker

### Local con Docker Compose

```bash
# Levantar todo (MongoDB + Redis + API)
docker-compose up -d

# Ver logs
docker-compose logs -f api

# Parar
docker-compose down
```

### Solo construir la imagen
```bash
docker build -t kickvoixe-backend .
docker run -p 3000:3000 --env-file .env kickvoixe-backend
```

---

## 🚀 Deployment Producción

### Opción 1: Railway (Recomendado, ~5 min)

1. Conectar GitHub repo a Railway
2. Crear nuevo proyecto
3. Agregar MongoDB plugin
4. Agregar variables de entorno (todas las del `.env`)
5. ¡Deploy automático!

```bash
# CLI
npm install -g @railway/cli
railway login
railway init
railway up
```

### Opción 2: Render

1. Crear Web Service en https://render.com
2. Conectar repo
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Agregar env vars
6. Deploy

### Opción 3: Heroku

```bash
heroku create kickvoixe-api
heroku addons:create mongolab:sandbox
heroku config:set JWT_SECRET=xxx
git push heroku main
```

### Opción 4: DigitalOcean / AWS / GCP

VPS tradicional con PM2:

```bash
# En el servidor
npm install -g pm2
pm2 start src/server.js --name kickvoixe-api
pm2 save
pm2 startup
```

---

## 🔧 Production Checklist

Antes de ir a producción:

- [ ] `JWT_SECRET` y `JWT_REFRESH_SECRET` cambiados (64+ chars)
- [ ] `NODE_ENV=production`
- [ ] `MONGODB_URI` apunta a BD de producción (con auth)
- [ ] `ALLOWED_ORIGINS` solo dominios de producción
- [ ] Stripe en **Live Mode** (no Test)
- [ ] Webhook de Stripe apuntando a `https://api.tudominio.com/payments/webhook`
- [ ] Firebase Storage rules configuradas
- [ ] Emails verificados en SendGrid
- [ ] HTTPS habilitado (Let's Encrypt o Cloudflare)
- [ ] Rate limits ajustados al tráfico esperado
- [ ] Logs configurados (`LOG_FILE`)
- [ ] Backups de MongoDB automatizados
- [ ] Monitoreo: Sentry / DataDog / New Relic
- [ ] CI/CD con GitHub Actions
- [ ] Tests pasando en CI

---

## 🐛 Troubleshooting

### Error: "JWT_SECRET must be at least 32 characters"
Genera uno largo: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`

### Error: "MongoDB connection failed"
- Verificar que MongoDB esté corriendo: `docker ps` o `brew services list`
- Verificar `MONGODB_URI` en `.env`

### Error: "Firebase Storage not initialized"
- Verificar `FIREBASE_PRIVATE_KEY` tenga `\n` reales (no escapados)
- Bucket debe existir: `gs://${FIREBASE_PROJECT_ID}.appspot.com`

### Error en webhook de Stripe
- Verificar `STRIPE_WEBHOOK_SECRET`
- En local usar `stripe listen --forward-to localhost:3000/payments/webhook`
- Body debe ser raw (verificado en `src/server.js`)

### "Cannot find module 'compression'"
```bash
npm install
```

---

## 📞 Soporte

- **Docs**: `API_SPEC.md`
- **Arquitectura**: `BACKEND_ARQUITECTURA.md` (en carpeta padre)
- **Issues**: GitHub Issues

---

## 🎯 Próximos Pasos

Después de tener todo corriendo:

1. **Probar endpoints** con Postman / Insomnia
2. **Conectar frontend** (auth.html, dashboard.html)
3. **Configurar dominio** y HTTPS
4. **Setup CI/CD**
5. **Lanzar Beta!** 🚀
