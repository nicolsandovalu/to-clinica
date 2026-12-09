# TO Clínica — Configuración del entorno y despliegue

Guía paso a paso para levantar el proyecto en desarrollo, verificarlo y desplegar el backend en Render (plan gratuito) con la base de datos en Neon (PostgreSQL).
Cada paso indica si **se ejecutó y verificó** (✔) o si **queda pendiente de ejecutar** (⏳). No se dan por hechos pasos que no se han ejecutado.

**Última actualización: 08-12-2026.**

## 1. Requisitos

| Herramienta | Versión usada | Para qué |
|---|---|---|
| Node.js | 22 o superior | App (Expo SDK 58) |
| Python | 3.13 (`PYTHON_VERSION=3.13.7` en `render.yaml`) | Backend Django |
| Git | cualquiera reciente | Control de versiones (repositorio en GitHub) |
| Cuenta Expo y EAS CLI | — | Compilar la app (✔ 07 y 08-12); EAS CLI 27.11.0 o superior |
| Cuenta Render | plan gratuito | Hospedar el backend (✔) |
| Cuenta Neon | plan gratuito | Base PostgreSQL (✔) |
| Teléfono Android | con bloqueo de pantalla configurado | Pruebas manuales (✔ Galaxy A57, Android 16) |

## 2. Estructura del repositorio

```
to-clinica/
  app/        React Native + Expo (TypeScript estricto)
  backend/    Python + Django + Django REST Framework
  docs/       Esta guía y evidencias
  render.yaml Blueprint de Render (web service; la base está en Neon)
```

## 3. Backend en local ✔ (verificado el 08-12-2026)

Todos los comandos de esta sección se ejecutan **desde la carpeta `backend/`** (también `cargar_datos_ficticios`).

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate      macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

**El backend no lee archivos `.env`:** las variables deben definirse en la terminal. `backend/.env.example` sirve solo como lista de referencia. Con un `.env` y sin variables en la terminal, el arranque falla con `Falta la variable de entorno DJANGO_SECRET_KEY`.

```powershell
# Windows (PowerShell)
$env:DJANGO_SECRET_KEY = "una-cadena-larga-solo-para-desarrollo"
$env:DJANGO_DEBUG = "1"
```

```bash
# macOS / Linux
export DJANGO_SECRET_KEY="una-cadena-larga-solo-para-desarrollo"
export DJANGO_DEBUG=1
```

| Variable | Valor en desarrollo | Notas |
|---|---|---|
| `DJANGO_SECRET_KEY` | cualquier cadena larga | Obligatoria: sin ella el servidor no arranca |
| `DJANGO_DEBUG` | `1` | Habilita SQLite local, `/admin/` y desactiva la redirección a HTTPS |

Con `DJANGO_DEBUG=0` (producción) también se exigen `DATABASE_URL` (PostgreSQL) y `DJANGO_ALLOWED_HOSTS`. La conexión a PostgreSQL fuerza TLS (`sslmode=require`), comprueba conexiones inactivas (Neon suspende el cómputo sin uso) y, con el host `-pooler`, desactiva los cursores del lado del servidor (pruebas en `tests/test_base_datos.py`).

```bash
python manage.py migrate
python manage.py cargar_datos_ficticios --cantidad 5   # solo datos inventados
python manage.py runserver
```

Si la cuenta de demostración no existe, `cargar_datos_ficticios` la crea y muestra su contraseña una sola vez.

### Verificación del backend

```bash
python manage.py test
flake8 .
coverage run manage.py test
coverage report
python manage.py check --deploy  # con variables de producción (ver sección 5)
```

Resultados del 08-12-2026 (Linux, Python 3.13, copia del código, SQLite local):

| Comprobación | Resultado | Estado |
|---|---|---|
| `manage.py test` | 108 pruebas aprobadas | ✔ |
| `coverage report` (sin contar `tests/`) | 97 % | ✔ |
| `check --deploy` (variables de producción ficticias) | 2 advertencias de HSTS (W005 y W021), sin errores | ✔ |
| `flake8 .` | 6 líneas sobre 100 caracteres: 3 en `sembrar_rendimiento.py` y 3 en `tests/test_casos_pl.py` | ⏳ corregir |

## 4. App en local

```bash
cd app
npm ci
cp .env.example .env
# EXPO_PUBLIC_API_URL = URL HTTPS del backend (ver sección 5)
```

> El 03-12 `npm ci` fallaba (commit `27a3d86`) porque `package.json` y `package-lock.json` no coincidían. Se corrigió en el commit `089d273`.

### Verificación de la app ✔

```bash
npm test -- --coverage
npm run typecheck        # tsc --noEmit
npm run lint             # eslint .
```

| Comprobación | Último resultado registrado |
|---|---|
| Jest | 389 pruebas aprobadas y 5 omitidas (07-12-2026, entorno aislado) |
| Cobertura de líneas | 89,39 % (03-12-2026) |
| `typecheck` y `lint` | sin errores (03-12-2026) |

Las pruebas de integración de `__tests__/integracionPI.test.ts` solo se activan si se define `API_PRUEBA` (URL de una API de prueba) y `CLAVE_PRUEBA`.

### Ejecución en el teléfono

La app usa módulos nativos (`expo-sqlite` con SQLCipher, `expo-speech-recognition`), por lo que **no funciona completa en Expo Go**: en Expo Go la base local cae a SQLite sin cifrar (solo desarrollo, deja un aviso en consola). Para probar dictado y cifrado se necesita una compilación propia.

**Compilación en la nube con EAS ✔** (perfil `preview` de `app/eas.json`: APK de distribución interna que apunta a la API desplegada):

```bash
cd app
eas login
eas build --platform android --profile preview
```

| Compilación | Fecha | Detalle |
|---|---|---|
| `862372ff` | 07-12-2026 | Perfil `preview` |
| `d7b1410b` | 08-12-2026 | SDK 58.0.0, versión 1.0.0 (1), commit `f5edc42` con cambios locales; instalada en el teléfono |

En el teléfono (Galaxy A57, Android 16) se verificaron el 08-12 el uso sin conexión y la reinstalación con restauración de datos (PI-03).

**Compilación local ⏳** (`npx expo run:android`, con depuración USB): en Windows, desde `C:\Users\…\to-clinica\app`, falló porque una ruta superó los 260 caracteres. Opciones: compilar con EAS (usada) o clonar en una carpeta de ruta corta (no probada). El perfil `development` de `eas.json` está definido; no hay una compilación registrada con él.

## 5. Despliegue: base en Neon y backend en Render (plan gratuito) ✔

Arquitectura: app móvil (EAS Build) → API Django en Render → PostgreSQL en Neon.

| Comprobación | Estado |
|---|---|
| API desplegada en `https://to-clinica-api.onrender.com` y usada con Neon (mediciones del 02-12) | ✔ |
| `GET /salud/` responde 200 en los registros de Render (08-12) | ✔ |
| HTTP redirige a HTTPS (301) (08-12) | ✔ |
| Último despliegue revisado: commit `c9b1a75` del 23-11. No incluye la migración `0003`, las validaciones nuevas ni las librerías actualizadas | ⏳ volver a desplegar |
| Captura del registro de despliegue sin errores | ⏳ |

Los pasos siguientes sirven para reproducir el despliegue desde cero.

### 5.1 Base de datos en Neon

1. Crear un proyecto en Neon (el informe EV2 indica la región São Paulo) y una base `to_clinica`.
2. En el panel, **Connect**: copiar dos cadenas de conexión:
   - **con pooler** (host con `-pooler`): para `DATABASE_URL` en Render.
   - **directa** (sin `-pooler`): para respaldos con `pg_dump` y para tareas administrativas.
3. Ambas deben terminar en `?sslmode=require`; la aplicación lo exige igualmente.

### 5.2 Backend en Render

`render.yaml` define un *web service* Python (`rootDir: backend`, build con `bash build.sh`, arranque con `gunicorn config.wsgi:application`, health check en `/salud/`). Ya no declara base de datos propia.

1. Subir los cambios a GitHub (`git push`).
2. En Render: **New → Blueprint**, conectar el repositorio y seleccionar `render.yaml`.
3. Render pide los secretos marcados `sync: false`:
   - `DATABASE_URL`: cadena **con pooler** de Neon.
   - `DJANGO_ALLOWED_HOSTS`: el dominio que Render asigne (por ejemplo `to-clinica-api.onrender.com`).
   - `RESPALDO_CLAVE_HEX`: clave AES-256 de 64 hex. Generar con `python -c "import secrets; print(secrets.token_hex(32))"` y **guardarla fuera del repositorio**.
   `DJANGO_SECRET_KEY` se genera sola.
4. Esperar el primer despliegue. `build.sh` instala dependencias, ejecuta `check --deploy` y aplica migraciones; si algo falla, el despliegue se detiene.
5. Comprobar `https://<dominio>/salud/` → `{"estado": "ok"}`.
6. En `app/.env` definir `EXPO_PUBLIC_API_URL=https://<dominio>` y reconstruir la app.

> No verificado: que las migraciones de `build.sh` funcionen a través del host `-pooler` de Neon (PgBouncer). Si fallaran, usar temporalmente la cadena directa en `DATABASE_URL`.

### Cuenta de la terapeuta ⏳ (procedimiento sin verificar)

La API no tiene registro público: la cuenta se crea con `python manage.py createsuperuser`. El plan gratuito de Render no ofrece terminal en el servicio, por lo que el procedimiento propuesto es ejecutarlo en un equipo autorizado, desde `backend/`, con `DJANGO_SECRET_KEY` y `DATABASE_URL` (cadena directa de Neon) definidas en la terminal. La contraseña debe tener al menos 8 caracteres con mayúscula, minúscula, número y carácter especial, y no ser una contraseña común.

### Limitaciones conocidas del plan gratuito

| Aspecto | Efecto | Fuente |
|---|---|---|
| Servicio web gratuito | Se suspende tras inactividad; el primer acceso tarda en reactivarse (la app tolera hasta 120 s). Observado: apagado a los 14 min 57 s sin uso; al despertar respondió 503 y luego 200 en menos de 40 s | Comentario de `render.yaml`, RNF-02 y registros de Render |
| Plan gratuito de Neon | El cómputo se suspende sin uso y se reactiva al conectar (primer acceso más lento); límites de almacenamiento y retención según el plan vigente. **No verificado**: revisar condiciones en el sitio de Neon antes de usar datos clínicos reales | Documentación de Neon (pendiente de contrastar) |

> Decisión (23-11-2026): base en Neon, coherente con el informe EV2; `render.yaml` ya no usa la base de Render.

## 6. Respaldo cifrado ⏳

```bash
RESPALDO_CLAVE_HEX=<64 hex> DATABASE_URL=<cadena directa de Neon, sin -pooler> python respaldo/respaldar.py --salida respaldos/
RESPALDO_CLAVE_HEX=<64 hex> python respaldo/respaldar.py --descifrar respaldos/respaldo-AAAAmmdd-HHMMSS.enc --salida volcado.dump
```

Requiere `pg_dump` instalado, con versión igual o superior a la del servidor PostgreSQL de Neon (no verificado). El script se probó con pruebas automáticas (`tests/test_infraestructura.py`); no se ha ejecutado contra una base real. Los `.enc` están excluidos de Git.

Las variables se escriben como arriba en Bash; en PowerShell se definen antes con `$env:NOMBRE = "valor"`.

**Cuidado:** el volcado descifrado (`volcado.dump`) contiene datos clínicos sin cifrar y la extensión `.dump` **no** está en `.gitignore`. Guardarlo fuera del repositorio y eliminarlo al terminar.

Para cerrar este paso falta: generar un respaldo real, descifrarlo, restaurarlo en una base de prueba vacía (por ejemplo con `pg_restore --no-owner`) y anotar fecha y resultado.

## 7. Seguridad del repositorio

- `.env`, `.env.*` (salvo `.env.example`), `*.sqlite3`, `*.sql`, `*.enc`, `*.pem` y `*.key` están en `.gitignore`.
- Antes de cada commit: `git status` para confirmar que no hay secretos ni bases de datos en el área de preparación.

## 8. Limitaciones y pendientes

| N.º | Asunto | Qué hacer | Cuándo |
|---|---|---|---|
| 1 | Plan gratuito: la API se suspende sin uso | Esperar el primer acceso; evaluar plan de pago o monitoreo de `/salud/` | Antes del uso real |
| 2 | Respaldo y restauración sin probar con datos reales de la base | Sección 6 | Antes del uso real |
| 3 | Librerías del backend actualizadas a Django 6.1.1, DRF 3.18.2 y cryptography 50.0.0 (08-12: 108 pruebas aprobadas y `pip-audit` sin avisos) | Desplegar en Render | Antes del uso real |
| 4 | Líneas largas que marca `flake8` | Dividirlas | Siguiente cambio |
| 5 | Identificador Android `com.anonymous.toclinica` | Definir uno propio. Cambiarlo crea otra app para Android: sincronizar los datos antes y restaurarlos en la nueva | Antes de publicar |
| 6 | Textos de permisos de micrófono y dictado para iOS en inglés (`app.json`) | Traducirlos | Antes de publicar en iOS |
