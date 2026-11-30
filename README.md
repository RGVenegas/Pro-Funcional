# ProFuncional — Ecosistema de Gestión Kinésico-Deportiva

Ecosistema digital integral compuesto por una **Plataforma Web (PC)** para la administración, kinesiólogos, entrenadores y pacientes del centro, y una **App Móvil exclusiva para Miembros (Android APK / PWA iOS)** enfocada en autogestión de reservas, evolución clínica y credencial QR.

Conecta la rehabilitación kinésica con el entrenamiento funcional gestionando citas con aislamiento transaccional `Serializable`, fichas clínicas evolutivas (SOAP, dolor EVA 1–10, movilidad articular ROM `0°–360°`), propagación de restricciones físicas al entrenador, regla de cancelación/reagendamiento de **3 horas**, pagos embebidos con **Mercado Pago**, notificaciones **Web Push (VAPID)** y soporte offline.

---

## 🌐 Arquitectura de Producción Actual

| Capa | Plataforma | Rol |
| :--- | :--- | :--- |
| **Frontend Web / PWA** | **Vercel** ([`vercel.json`](./vercel.json)) | Despliegue automático desde `main` con HTTPS, SPA fallback y Service Worker (`/sw.js`). |
| **Backend API REST** | **Render** ([`render.yaml`](./render.yaml)) | Servicio Node.js/NestJS en región **Ohio (US East)** con HTTPS automático (`https://pro-funcional.onrender.com/api`). |
| **Base de Datos** | **Neon Cloud PostgreSQL** | Base de datos relacional PostgreSQL SSL (`us-east-2`, co-localizada con Render) administrada con Prisma ORM 5. |
| **App Móvil (Android / iOS)** | **Capacitor 8 + GitHub Actions** | Compilación automática del instalador público `ProFuncional-Android.apk` y bundle `ProFuncional-PlayStore.aab` conectados por HTTPS al backend en Render. |
| **Keep-Alive & CI** | **GitHub Actions** ([`.github/workflows/`](./.github/workflows/)) | Validación continua de frontend/backend, compilación móvil y ping periódico a `/api/v1/health`. |

> **Separación de accesos PC vs. App Móvil:**
> - **Web en PC (Vercel):** permite acceso tanto de **Miembros / Pacientes** como de **Personal / Administración** (`ADMIN`, `KINESIOLOGO`, `COACH`), e incluye el botón y QR para descargar la app móvil.
> - **App Móvil instalada (APK Android / PWA móvil):** es **exclusiva para Miembros / Pacientes** (oculta la pestaña de Personal, bloquea acceso administrativo en el teléfono y oculta los avisos de descarga de app).

---

## 🛠️ Stack Tecnológico

### 💻 Frontend & Móvil
- **Framework & Lenguaje:** React 18 + TypeScript + Vite 6
- **Estilos & UI:** Tailwind CSS v4 (Identidad `#00E676` / `#00B4D8`) + Radix UI + Lucide Icons
- **Gráficos Clínicos:** Recharts (curvas evolutivas de dolor EVA y rango articular ROM °)
- **Resiliencia & Móvil:** PWA instalable con cola FIFO offline (`src/app/data/offlineQueue.ts`), credencial QR (`qrcode.react`) y empaquetado nativo Android/iOS con **Capacitor 8** (`com.profuncional.app`)
- **Accesibilidad (WCAG 2.1 AA):** Safe Areas (`env(safe-area-inset-*)`), inputs ≥ 16px en iOS, áreas táctiles ≥ 44×44px (`.touch-target-44`) y atributos ARIA

### ⚙️ Backend (API REST)
- **Framework:** NestJS 10 + TypeScript (puerto por defecto `3001`, prefijo global `/api`)
- **Persistencia:** Prisma ORM 5 + PostgreSQL (Neon Cloud), transacciones `Serializable` con reintento ante conflictos `P2034`
- **Seguridad:** Autenticación JWT (`JwtAuthGuard`), RBAC por roles (`RolesGuard`: `ADMIN`, `KINESIOLOGO`, `COACH`, `PATIENT`), hash `bcrypt` (salt 10) y `ValidationPipe` estricto (`whitelist`, `forbidNonWhitelisted`)
- **Integraciones:** Mercado Pago Orders API + Payment Bricks (`@mercadopago/sdk-react`), Web Push (`web-push` VAPID) y reactivación por enlaces dinámicos WhatsApp (`wa.me`)
- **Documentación OpenAPI:** Swagger interactivo en `/api/docs` y Health Check en `/api/v1/health`

---

## 📋 Módulos e Historias de Usuario Implementadas (HU-01 a HU-26)

### 🖥️ Gestión Clínica y Administrativa (Web PC)
- **HU-01 · Agenda & Bloques Horarios:** Configuración de bloques semanales (`KINE_BOX` / `FUNCTIONAL`), profesionales y aforos.
- **HU-02 · Parrilla Diaria y Asistencia:** Control en tiempo real de citas con marcado de *Asistió* (`ATTENDED`) o *No-Show* (`NO_SHOW`).
- **HU-05 · Ficha Clínica Evolutiva (SOAP, EVA, ROM):** Creación, edición (`PATCH`) y eliminación (`DELETE`) de evaluaciones clínicas con dolor EVA (`1–10`) y movilidad ROM (`0°–360°`).
- **HU-07 · Trazabilidad Clínica al Entrenador:** Propagación automática de restricciones físicas hacia el perfil visible para coaches, degradando rutinas aprobadas (`approved` → `draft`) ante cualquier cambio clínico.
- **HU-10 · Dashboard de Métricas & Riesgo No-Show:** Panel `AdminRiskDashboard` para detectar alumnos con ≥ 3 inasistencias consecutivas, liberar cupos y reactivar contacto vía WhatsApp (`wa.me`).

### 📱 Experiencia del Paciente (Web & App Móvil)
- **HU-03 · Agendamiento Autónomo:** Grilla con vista carrusel / lista compacta (`360px+`), reserva atómica y descuento de saldo de paquete vigente.
- **HU-04 · Regla de 3 Horas (Cancelación y Reagendamiento):**
  - Cancelación con ≥ 3 h de anticipación: libera el cupo y reembolsa `+1` sesión al paquete original (`isRefunded = true`).
  - Cancelación con < 3 h: libera el cupo sin reembolso (`isRefunded = false`).
  - Reagendamiento permitido con ≥ 3 h dentro de la vigencia del paquete.
- **HU-06 · Curvas de Evolución Kinésica:** Visualización gráfica del descenso de dolor EVA y ganancia de movilidad ROM.
- **HU-11 · Confirmación, Credencial QR y Recordatorios:** Confirmación previa (ventana de 90 min), tarjeta digital con QR (`PROFUNCIONAL:<id>`), exportación iCal/Google Calendar y notificaciones Web Push (VAPID).

### 💳 Pasarela de Pagos Mercado Pago (HU-20 a HU-26)
- **Checkout Embebido On-Site:** Modal con `@mercadopago/sdk-react` (Payment Bricks), selector de tarjetas sandbox y Device Fingerprinting (`X-Meli-Session-Id`).
- **Orders API & Multitarjeta Chile:** Mapeo automático `visa`/`master` de débito a `debvisa`/`debmaster` (1 cuota), manejo de prepago sin `installments`, idempotencia (`X-Idempotency-Key`) y acreditación automática de paquetes en Neon PostgreSQL con vigencia de 30 días y registro en `ActivityLog`.

---

## 🚀 Guía Rápida de Desarrollo Local

### 1. Configuración Inicial *(solo la primera vez)*

```bash
# 1. Instalar dependencias de Frontend (requiere --legacy-peer-deps) y Backend
npm install --legacy-peer-deps
cd backend && npm install && cd ..

# 2. Copiar plantillas de variables de entorno y completar credenciales reales
cp .env.example .env
cp backend/.env.example backend/.env

# 3. Generar el cliente Prisma ORM (y opcionalmente sincronizar/cargar datos iniciales)
cd backend
npx prisma generate
# npx prisma db push
# npx prisma db seed
cd ..
```

### 2. Ejecución Diaria en Local

#### Backend NestJS (Terminal 1)
```bash
cd backend
npm run start:dev
```
- **API REST:** `http://localhost:3001/api`
- **Swagger OpenAPI:** `http://localhost:3001/api/docs`
- **Health Check:** `http://localhost:3001/api/v1/health`

#### Frontend React + Vite (Terminal 2)
```bash
npm run dev
```
- **Acceso Local PC:** `http://localhost:5173` *(con proxy automático `/api` → `http://127.0.0.1:3001`)*
- **Acceso en red local Wi-Fi:** `http://<TU_IP_LOCAL>:5173`

### 3. Compilación para Producción

```bash
# Frontend (genera /dist)
npm run build

# Backend (genera /backend/dist)
cd backend && npm run build && cd ..
```

---

## ☁️ Despliegue en Producción (Render + Vercel + Neon)

1. **Base de Datos (Neon):** mantén tus cadenas `DATABASE_URL` y `DIRECT_URL` de Neon PostgreSQL (`sslmode=require`).
2. **Backend (Render):**
   - Configurado en [`render.yaml`](./render.yaml) (`Root Directory: backend`, región `Ohio`, plan `Free`).
   - **Build Command:** `npm ci --include=dev && npx prisma generate && npm run build`
   - **Start Command:** `npm run start:prod`
   - **Health Check Path:** `/api/v1/health`
   - **Variables de entorno en Render:** `NODE_ENV=production`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` *(opcionales para push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`)*.
3. **Frontend (Vercel):**
   - Configurado en [`vercel.json`](./vercel.json) (`Framework Preset: Vite`, `Root Directory: ./`).
   - **Variables de entorno en Vercel:**
     - `VITE_API_URL` = `https://pro-funcional.onrender.com/api`
     - `VITE_MP_PUBLIC_KEY` = *(tu Public Key de Mercado Pago)*
4. **Actualizaciones automáticas:** cada `git push` a `main` actualiza automáticamente Vercel, Render y genera un nuevo APK Android en GitHub Releases.

*(Nota: la carpeta [`terraform/`](./terraform/) se conserva en el repositorio como referencia declarativa IaC opcional para arquitecturas alternativas.)*

---

## 📱 App Móvil (Android APK / Play Store & iOS)

El proyecto cuenta con proyectos nativos inicializados en `/android` y `/ios` bajo el identificador **`com.profuncional.app`** y compilación automática en [`.github/workflows/build-mobile-apk.yml`](./.github/workflows/build-mobile-apk.yml).

### Descarga Pública Directa (Sin cuentas de tienda)
- **Android (`.apk` directo conectado por HTTPS a Render + Neon):**
  `https://github.com/RGVenegas/Pro-Funcional/releases/latest/download/ProFuncional-Android.apk`
  *(También disponible desde el botón **"Google Play / APK Android"** o escaneando el **Código QR** al abrir la web en PC/navegador.)*
- **iPhone / iOS (PWA instalable):** abre la URL de Vercel en **Safari** → **Compartir** → **"Agregar a pantalla de inicio"**.
- Si cambias la URL del backend en el futuro, puedes definir `VITE_API_URL` y `VITE_MP_PUBLIC_KEY` en **GitHub Settings → Secrets and variables → Actions → Variables**.

### Publicación en Tiendas (Google Play & Apple App Store)
- **Google Play Store:** descarga `ProFuncional-PlayStore.aab` desde **GitHub Releases** (o compílalo localmente con `npm run mobile:sync && npm run mobile:open` en Android Studio + JDK 21) y súbelo a [Google Play Console](https://play.google.com/console). Opcionalmente configura `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD` en GitHub Secrets para firmar con tu propia llave permanente.
- **Apple App Store:** sincroniza con `npm run mobile:build:ios`, abre `/ios/App/App.xcodeproj` en Xcode (`npm run mobile:open:ios`), firma con tu cuenta de [Apple Developer](https://developer.apple.com/programs/) o ejecuta el workflow manual `workflow_dispatch` (`build-ios` en `macos-14`) para generar `ProFuncional-iOS-Unsigned.ipa`.

---

## 🧪 Pruebas y Validación

### Pruebas Unitarias (sin requerir servidor encendido — 48/48 aprobadas)
```bash
npm run test:unit
```
Ejecuta las **8 suites (48 tests)** en [`tests/unit/`](./tests/unit/) cubriendo fechas/zonas horarias, ciclos de membresía, dominio clínico SOAP/EVA/ROM, políticas de reserva 3h, normalización Mercado Pago, autenticación `bcrypt`, exportación iCal/WhatsApp y cola offline.

### Pruebas de Integración, Seguridad, Resiliencia y Carga
Con el backend corriendo en local (`cd backend && npm run start:dev`), o indicando `API_URL=https://pro-funcional.onrender.com/api`:

```bash
# Ejecutar todas las suites de integración API (28 casos):
npm run test:all

# Suites individuales:
npm run test:functional   # Login, JWT, Health Check y bloques
npm run test:security     # RBAC Guards (401/403) y Mass Assignment (400)
npm run test:clinical     # Ficha SOAP y validación de límites EVA/ROM
npm run test:business     # Regla de 3 horas, paquetes y fechas pasadas
npm run test:payments     # Mercado Pago Checkout API, Webhooks e idempotencia
npm run test:resilience   # Fallo de dependencias, rollback BD y desconexión TCP
npm run test:load         # Carga concurrente (50 VUs / 1.000 peticiones)
```

> 📄 **Guía detallada de comandos:** [`COMANDOS_PRUEBAS.md`](./COMANDOS_PRUEBAS.md)  
> 📂 **Evidencias forenses:** [`evidencias/`](./evidencias/)

---

## 👥 Cuentas de Demostración (Seed en Neon PostgreSQL)

Definidas en [`backend/prisma/seed.ts`](./backend/prisma/seed.ts):

| Perfil | Correo de Acceso | Contraseña | Rol / Paquete |
| :--- | :--- | :--- | :--- |
| **Administrador (Web PC)** | `admin@profuncional.cl` | `admin1234` | `ADMIN` — Panel Staff |
| **Kinesiólogo (Web PC)** | `andres.morales@profuncional.cl` | `admin1234` | `KINESIOLOGO` — Fichas SOAP / Staff |
| **Paciente (Tendinopatía / Funcional)** | `juan.perez@gmail.com` | `password123` | `PATIENT` — Pack Readaptación Total (12 ses) |
| **Paciente (Post-op LCA)** | `camila.gonzalez@gmail.com` | `password123` | `PATIENT` — Pack Recuperación Activa (8 ses) |
| **Paciente (Plan Vencido)** | `matias.rojas@gmail.com` | `password123` | `PATIENT` — Pack Básico Kinesiológico (4 ses) |
