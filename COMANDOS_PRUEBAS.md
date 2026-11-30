# 🧪 Guía Rápida de Comandos de Pruebas
## Proyecto: ProFuncional — Sistema de Gestión Kinésico-Deportiva

Esta guía reúne los comandos exactos para ejecutar las **pruebas unitarias** (sin servidor) y las **pruebas de integración, seguridad, resiliencia y carga** del sistema.

---

### ⚡ 1. Pruebas Unitarias (Sin necesidad de levantar el backend)

Ejecuta las **8 suites (48 tests unitarios)** en memoria con Node.js Native Test Runner (`tests/unit/*.test.mjs`):

```bash
npm run test:unit
```

Cubre: fechas y zona horaria (`America/Santiago`), ciclos de membresía y periodo de gracia, validaciones SOAP/EVA/ROM, regla de 3 horas y aforos, normalización de tarjetas Mercado Pago Chile, `bcrypt`/planes, exportación iCal/WhatsApp y cola offline FIFO.

---

### ⚙️ 2. Pruebas contra Backend en Vivo (Integración, Seguridad, Resiliencia y Carga)

#### Requisito previo
Levanta el backend localmente en una terminal:
```bash
cd backend
npm run start:dev
```
*(Espera a que la consola confirme `http://localhost:3001/api`. También puedes apuntar al servidor en Render definiendo la variable de entorno `API_URL=https://pro-funcional.onrender.com/api`.)*

#### Comandos desde la raíz del repositorio

| Comando `npm run` | Script directo `node` | Dimensión / Cobertura |
| :--- | :--- | :--- |
| `npm run test:unit` | `node --experimental-strip-types --test tests/unit/*.test.mjs` | **Unitarias (8 suites / 48 tests, sin backend)** |
| `npm run test:all` | `node scripts/run-all-tests.mjs` | **Orquestador Maestro API (28 pruebas)** |
| `npm run test:functional` | `node scripts/run-functional-tests.mjs` | Funcional (Login, JWT, Bloques, Health) |
| `npm run test:security` | `node scripts/run-security-rbac-tests.mjs` | Seguridad y RBAC (`401`/`403`/Mass Assignment) |
| `npm run test:clinical` | `node scripts/run-clinical-tests.mjs` | Ficha Kinésica SOAP y límites EVA/ROM |
| `npm run test:business` | `node scripts/run-business-rules-tests.mjs` | Reglas de Negocio, Regla 3h y Saldos |
| `npm run test:payments` | `node scripts/run-payments-tests.mjs` | Pasarela Mercado Pago y Webhooks |
| `npm run test:resilience` | `node scripts/run-resilience-tests.mjs` | **No Funcional: Resiliencia y Fallos** |
| `npm run test:load` | `node scripts/run-load-tests.mjs` | **No Funcional: Carga (50 VUs / 1.000 reqs)** |

---

### 📂 Evidencias Generadas

Cada ejecución de los scripts de integración guarda sus reportes en formato Markdown y JSON en [`evidencias/`](./evidencias/):

* `evidencias/reporte-consolidado-hito-3.md` *(Consolidado maestro)*
* `evidencias/reporte-pruebas-unitarias.md` *(Detalle de las 48 pruebas unitarias)*
* `evidencias/resultado-pruebas-funcionales.md` y `.json`
* `evidencias/resultado-seguridad-rbac.md` y `.json`
* `evidencias/resultado-ficha-clinica.md` y `.json`
* `evidencias/resultado-reglas-negocio.md` y `.json`
* `evidencias/resultado-pagos.md` y `.json`
* `evidencias/resultado-resiliencia.md` y `.json`
* `evidencias/resultado-pruebas-carga.md` y `.json`
