# MarketOps — Desarrollo Web (Tarea 3: MongoDB + JWT + AWS)

## 1. Descripción del proyecto

MarketOps es una plataforma web desarrollada para la asignatura de Desarrollo Web orientada a la gestión y administración de un market, permitiendo organizar productos, inventario, ventas y ganancias en un solo lugar.

En esta tercera entrega la aplicación evoluciona desde archivos JSON estáticos hacia una arquitectura completa con **frontend en HTML + Alpine.js**, **API REST en Express**, **persistencia en MongoDB** y **autenticación y autorización con JWT**. Cada usuario registrado cuenta con sus propios datos privados en la base de datos.

- **Proyecto seleccionado:** MarketOps
- **Integrantes:** [Jorge Clavijo, Benjamín Huerta, Matías Sepulveda]
- **URL pública:** http://100.57.75.198/
- **Elastic IP:** 100.57.75.198
- **Repositorio:** https://github.com/Yorxh14/MarketOps_DesarrolloWeb

---

## 2. Arquitectura y tecnologías utilizadas

1. **Nginx (`1.28.3`)** sirve las vistas estáticas desde `/var/www/html/` y actúa como proxy inverso redirigiendo las rutas `/api/` hacia `http://127.0.0.1:3000`.
2. **API Express (`api/server.js`)** escucha únicamente en `127.0.0.1:3000` y es administrada en segundo plano mediante **PM2** (`api-marketops`).
3. **MongoDB** se ejecuta localmente en `127.0.0.1:27017` (sin exposición pública) para persistir los usuarios y productos de cada cuenta.

| Tecnología | Uso en el proyecto |
|---|---|
| HTML5 / CSS3 | Estructura de vistas y estilos propios (`css/style.css`, incluyendo `[x-cloak]`). |
| Bootstrap 5.3.8 (CDN) | Diseño adaptable, tarjetas, tablas, formularios y alertas. |
| Alpine.js 3.14.9 (CDN) | Estado reactivo, validaciones, búsquedas, filtros y manejo de vistas (`js/app.js`). |
| Chart.js (CDN) | Gráfico de facturación y ganancia por categoría en el Dashboard. |
| Node.js + Express 5 | API REST, validaciones de entrada y middleware de autenticación (`api/server.js`). |
| MongoDB (`mongodb` 7) | Base de datos NoSQL (`marketops`) para usuarios y productos persistentes. |
| bcrypt + jsonwebtoken | Hash seguro de contraseñas (12 rondas) y firma/verificación de JWT (`HS256`). |
| AWS EC2 + Nginx + PM2 | Despliegue en Ubuntu con Elastic IP, proxy inverso y gestión del proceso de la API. |

---

## 3. Estructura del proyecto

```text
MarketOps_DesarrolloWeb/
├── api/
│   ├── package.json
│   ├── package-lock.json
│   └── server.js
├── css/
│   └── style.css
├── js/
│   └── app.js
├── ganancias.html
├── index.html
├── inventario.html
├── registro.html
├── sesion.html
├── .gitignore
└── README.md
```

| Archivo | Descripción |
|---|---|
| `index.html` | Dashboard autenticado: perfil del usuario, stock bajo, ventas totales, gráfico por categoría y artículos populares. |
| `inventario.html` | Inventario del usuario con búsqueda, filtro por categoría, formulario para agregar productos y registro de ventas (`Vender 1`). |
| `ganancias.html` | Tabla de ganancias por producto con barras de progreso, búsqueda y filtro por categoría. |
| `sesion.html` | Formulario de inicio de sesión conectado a `POST /api/login`. |
| `registro.html` | Formulario de registro de nuevas cuentas conectado a `POST /api/registro`. |
| `js/app.js` | Componentes Alpine.js (`sesionApp`, `registroApp`, `dashboard`, `inventario`, `ganancias`) y helper `fetchProtegido()` con envío automático de JWT. |
| `css/style.css` | Estilos personalizados y regla `[x-cloak]`. |
| `api/server.js` | Servidor Express, conexión a MongoDB, middleware `requireJWT` y endpoints públicos y protegidos. |
| `api/package.json` | Dependencias y script de inicio de la API (`express`, `mongodb`, `bcrypt`, `jsonwebtoken`). |

---

## 4. Rutas de la API

### 4.1 Rutas públicas (sin JWT)

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/registro` | Valida nombre, correo y contraseña (mín. 8 caracteres), guarda la contraseña como hash `bcrypt` (coste 12) y carga 14 productos base asociados al nuevo usuario. |
| `POST` | `/api/login` | Verifica credenciales contra el hash almacenado y devuelve un JWT firmado (`HS256`, vigencia `1h`) junto con nombre y correo del usuario. |

### 4.2 Rutas protegidas (requieren `Authorization: Bearer <token>`)

Todas las rutas internas validan el JWT mediante `requireJWT`. Si falta el token, es inválido o venció, la API responde **HTTP 401**. Además, el servidor autoriza cada solicitud usando el `userId` (`sub`) extraído del token para que ningún usuario pueda ver ni modificar datos de otro.

| Método | Ruta | Descripción y autorización |
|---|---|---|
| `GET` | `/api/perfil` | Devuelve `id`, `nombre`, `correo` y `activo` del usuario autenticado (excluye `claveHash`). |
| `GET` | `/api/productos` | Lista exclusivamente los productos donde `usuarioId === req.auth.userId`. |
| `POST` | `/api/productos` | Crea un producto en MongoDB asociándolo al `usuarioId` autenticado. |
| `PATCH` | `/api/productos/:id/venta` | Registra la venta de unidades, descuenta stock y suma ingresos/ganancias. Si el producto pertenece a otro usuario responde **HTTP 403**. |

---

## 5. Colecciones de MongoDB

Base de datos: **`marketops`** (escuchando únicamente en `127.0.0.1:27017`).

- **`usuarios`**
  - Campos: `_id`, `nombre`, `correo`, `correoNormalizado`, `claveHash`, `activo`, `creadoEn`.
  - Índice único en `correoNormalizado` para impedir registros duplicados.
  - Nunca se guardan contraseñas en texto plano ni se expone `claveHash` en las respuestas.
- **`productos`**
  - Campos: `_id`, `usuarioId`, `codigo`, `nombre`, `categoria`, `cantidad`, `precio`, `costo`, `unidades_vendidas`, `ingresos`, `ganancia`, `creadoEn`.
  - Índice en `usuarioId` para aislar y consultar rápidamente los productos de cada usuario.

---

## 6. Flujo de autenticación y autorización con JWT

1. El usuario se registra en `registro.html` (`POST /api/registro`) e inicia sesión en `sesion.html` (`POST /api/login`).
2. Al validar credenciales, `api/server.js` firma un JWT con `process.env.JWT_SECRET` usando `algorithm: "HS256"`, `issuer: "api-marketops"`, `audience: "web-marketops"`, `expiresIn: "1h"` y `sub: <userId>`.
3. El frontend guarda el token en `localStorage` (`marketops_token`) y lo adjunta en cada petición protegida mediante `fetchProtegido()` en la cabecera `Authorization: Bearer <token>`.
4. En cada ruta interna, `requireJWT` verifica la firma, emisor, audiencia y vencimiento. Si la API devuelve `401`, el frontend limpia la sesión y redirige a `sesion.html`.

---

## 7. Variables de entorno del servidor

Se configuran exclusivamente en el entorno del servidor AWS (no se incluyen en el repositorio ni se exponen al navegador):

| Variable | Obligatoria | Valor por defecto | Descripción |
|---|---|---|---|
| `JWT_SECRET` | Sí | — | Clave secreta para firmar y verificar tokens JWT. Si falta, la API detiene su arranque. |
| `PORT` | No | `3000` | Puerto local donde escucha Express (`127.0.0.1`). |
| `MONGODB_URI` | No | `mongodb://127.0.0.1:27017` | URI de conexión local a MongoDB. |
| `DB_NAME` | No | `marketops` | Nombre de la base de datos en MongoDB. |

---

## 8. Ejecución y administración con PM2

```bash
# Instalar dependencias del backend (una sola vez)
cd /home/ubuntu/api
npm install

# Iniciar la API inyectando la variable secreta en el servidor
JWT_SECRET="<CLAVE_SECRETA_DEL_SERVIDOR>" pm2 start server.js --name api-marketops --update-env

# Guardar la lista de procesos y verificar estado/logs
pm2 save
pm2 status
pm2 logs api-marketops

# Reiniciar la API
pm2 restart api-marketops

# Detener la API
pm2 stop api-marketops
```

---

## 9. Pruebas reproducibles y resultados obtenidos

Las pruebas se ejecutaron contra la instancia desplegada en AWS (`http://100.57.75.198`).

### Prueba 1: Registro e inicio de sesión (datos válidos e inválidos)

```bash
# Registro válido
curl -s -w "\nHTTP %{http_code}\n" -X POST [http://100.57.75.198/api/registro](http://100.57.75.198/api/registro) \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Usuario A","correo":"usera_demo@test.com","contrasena":"Password123"}'

# Registro inválido
curl -s -w "\nHTTP %{http_code}\n" -X POST [http://100.57.75.198/api/registro](http://100.57.75.198/api/registro) \
  -H "Content-Type: application/json" \
  -d '{"nombre":"A","correo":"correo-malo","contrasena":"123"}'

# Login inválido
curl -s -w "\nHTTP %{http_code}\n" -X POST [http://100.57.75.198/api/login](http://100.57.75.198/api/login) \
  -H "Content-Type: application/json" \
  -d '{"correo":"usera_demo@test.com","contrasena":"ClaveMala999"}'

# Login válido
curl -s -w "\nHTTP %{http_code}\n" -X POST [http://100.57.75.198/api/login](http://100.57.75.198/api/login) \
  -H "Content-Type: application/json" \
  -d '{"correo":"usera_demo@test.com","contrasena":"Password123"}'
```

**Resultado obtenido:**
```text
-- Registro válido Usuario A:
{"mensaje":"Cuenta creada con éxito. Ahora puedes iniciar sesión."}
HTTP 201

-- Registro inválido:
{"mensaje":"Ingresa un nombre de al menos 2 caracteres."}
HTTP 400

-- Login inválido:
{"mensaje":"Correo o contraseña incorrectos."}
HTTP 401

-- Login válido Usuario A:
Token A recibido: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ... (HTTP 200)
```

### Prueba 2: Rutas internas rechazan solicitudes sin JWT

```bash
curl -s -w "\nHTTP %{http_code}\n" [http://100.57.75.198/api/perfil](http://100.57.75.198/api/perfil)
curl -s -w "\nHTTP %{http_code}\n" [http://100.57.75.198/api/productos](http://100.57.75.198/api/productos)
```

**Resultado obtenido:**
```text
{"mensaje":"Falta token de autenticación (Bearer)."}
HTTP 401
{"mensaje":"Falta token de autenticación (Bearer)."}
HTTP 401
```

### Prueba 3: Token inválido o vencido

```bash
curl -s -w "\nHTTP %{http_code}\n" [http://100.57.75.198/api/productos](http://100.57.75.198/api/productos) \
  -H "Authorization: Bearer token.invalido.123"
```

**Resultado obtenido:**
```text
{"mensaje":"Token inválido o vencido."}
HTTP 401
```

### Prueba 4: Aislamiento de datos privados entre usuarios

```bash
# 1. Usuario A crea "Producto Secreto A" con TOKEN_A
curl -s -X POST [http://100.57.75.198/api/productos](http://100.57.75.198/api/productos) \
  -H "Authorization: Bearer <TOKEN_A>" -H "Content-Type: application/json" \
  -d '{"nombre":"Producto Secreto A","categoria":"Alimentos","cantidad":10,"precio":2000,"costo":1000}'

# 2. Usuario B intenta registrar una venta sobre el producto de Usuario A
curl -s -w "\nHTTP %{http_code}\n" -X PATCH [http://100.57.75.198/api/productos/](http://100.57.75.198/api/productos/)<ID_PRODUCTO_A>/venta \
  -H "Authorization: Bearer <TOKEN_B>" -H "Content-Type: application/json" \
  -d '{"unidades":1}'

# 3. Verificar que el producto de Usuario A no aparece en la lista de Usuario B
curl -s [http://100.57.75.198/api/productos](http://100.57.75.198/api/productos) -H "Authorization: Bearer <TOKEN_B>" | grep -c "Producto Secreto A"
```

**Resultado obtenido:**
```text
Producto creado por Usuario A -> _id: 6b0e0663ae66b3dd305c1d0b
-- Usuario B intenta modificar producto de Usuario A:
{"mensaje":"No tienes permiso para modificar este producto."}
HTTP 403
-- ¿Usuario B ve 'Producto Secreto A' en su lista?:
Coincidencias encontradas: 0
```

### Prueba 5: Persistencia después de reiniciar la API

```bash
pm2 restart api-marketops
curl -s [http://100.57.75.198/api/productos](http://100.57.75.198/api/productos) -H "Authorization: Bearer <TOKEN_A>" | grep -c "Producto Secreto A"
```

**Resultado obtenido:**
```text
-- ¿Sigue existiendo 'Producto Secreto A' para Usuario A después del reinicio?:
Coincidencias encontradas: 1
```

### Prueba 6: Comunicación frontend → Nginx → API

```bash
curl -sI [http://100.57.75.198/](http://100.57.75.198/) | grep -E "HTTP/|Server:"
```

**Resultado obtenido:**
```text
HTTP/1.1 200 OK
Server: nginx/1.28.3 (Ubuntu)
```

Desde el navegador en `http://100.57.75.198/` se verificó el flujo completo: registro en `registro.html`, inicio de sesión en `sesion.html`, carga del dashboard y gráficos en `index.html`, creación de productos y registro de ventas en `inventario.html`, y actualización automática de barras en `ganancias.html`, comunicándose con la API a través de `/api/` mediante el proxy inverso de Nginx.
