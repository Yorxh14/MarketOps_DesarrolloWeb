const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const app = express();
app.use(express.json({ limit: "20kb" }));

const PORT = Number(process.env.PORT) || 3000;
const URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const DB_NAME = process.env.DB_NAME || "marketops";
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  console.error("ERROR FATAL: Falta la variable de entorno JWT_SECRET.");
  process.exit(1);
}

const JWT_OPCIONES = {
  issuer: "api-marketops",
  audience: "web-marketops"
};


const PRODUCTOS_BASE = [
  { codigo: 1, nombre: "Refrigerador", categoria: "Hogar", cantidad: 12, precio: 189990, costo: 155790, unidades_vendidas: 3, ingresos: 569970, ganancia: 102595 },
  { codigo: 2, nombre: "Lavadora", categoria: "Hogar", cantidad: 8, precio: 249990, costo: 199992, unidades_vendidas: 2, ingresos: 499980, ganancia: 99996 },
  { codigo: 3, nombre: "Teclado mecánico", categoria: "Gamer", cantidad: 3, precio: 79990, costo: 51993, unidades_vendidas: 6, ingresos: 479940, ganancia: 167979 },
  { codigo: 4, nombre: "Aspiradora", categoria: "Hogar", cantidad: 4, precio: 79990, costo: 55993, unidades_vendidas: 4, ingresos: 319960, ganancia: 95988 },
  { codigo: 5, nombre: "Fideos", categoria: "Alimentos", cantidad: 13, precio: 990, costo: 841, unidades_vendidas: 85, ingresos: 84150, ganancia: 12622 },
  { codigo: 6, nombre: "Teléfonos", categoria: "Gamer", cantidad: 1, precio: 759990, costo: 668791, unidades_vendidas: 1, ingresos: 759990, ganancia: 91199 },
  { codigo: 7, nombre: "Televisión", categoria: "Hogar", cantidad: 15, precio: 499990, costo: 424991, unidades_vendidas: 2, ingresos: 999980, ganancia: 149997 },
  { codigo: 8, nombre: "Mouse", categoria: "Gamer", cantidad: 30, precio: 34990, costo: 20994, unidades_vendidas: 12, ingresos: 419880, ganancia: 167952 },
  { codigo: 9, nombre: "Papas Lays", categoria: "Alimentos", cantidad: 30, precio: 2500, costo: 1750, unidades_vendidas: 70, ingresos: 175000, ganancia: 52500 },
  { codigo: 10, nombre: "Cerveza", categoria: "Licores", cantidad: 50, precio: 1000, costo: 650, unidades_vendidas: 120, ingresos: 120000, ganancia: 42000 },
  { codigo: 11, nombre: "Marraqueta", categoria: "Alimentos", cantidad: 100, precio: 500, costo: 375, unidades_vendidas: 300, ingresos: 150000, ganancia: 37500 },
  { codigo: 12, nombre: "Blue Label", categoria: "Licores", cantidad: 67, precio: 250000, costo: 195000, unidades_vendidas: 2, ingresos: 500000, ganancia: 110000 },
  { codigo: 13, nombre: "Harina", categoria: "Alimentos", cantidad: 17, precio: 1000, costo: 800, unidades_vendidas: 40, ingresos: 40000, ganancia: 8000 },
  { codigo: 14, nombre: "Audífonos", categoria: "Gamer", cantidad: 15, precio: 30000, costo: 18600, unidades_vendidas: 10, ingresos: 300000, ganancia: 114000 }
];

const cliente = new MongoClient(URI);
let usuarios;
let productos;


function requireJWT(req, res, next) {
  const encabezado = req.get("authorization") || "";
  const [esquema, token] = encabezado.split(" ");

  if (esquema !== "Bearer" || !token) {
    return res.status(401).json({ mensaje: "Falta token de autenticación (Bearer)." });
  }

  try {
    const claims = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_OPCIONES.issuer,
      audience: JWT_OPCIONES.audience
    });
    req.auth = { userId: claims.sub };
    next();
  } catch (error) {
    return res.status(401).json({ mensaje: "Token inválido o vencido." });
  }
}

app.post("/api/registro", async (req, res) => {
  try {
    const nombre = String(req.body?.nombre || "").trim();
    const correo = String(req.body?.correo || "").trim();
    const contrasena = req.body?.contrasena;

    if (nombre.length < 2) {
      return res.status(400).json({ mensaje: "Ingresa un nombre de al menos 2 caracteres." });
    }
    if (!correo.includes("@") || !correo.includes(".")) {
      return res.status(400).json({ mensaje: "Ingresa un correo electrónico válido." });
    }
    if (typeof contrasena !== "string" || contrasena.length < 8) {
      return res.status(400).json({ mensaje: "La contraseña debe tener al menos 8 caracteres." });
    }

    const correoNormalizado = correo.toLowerCase();
    const existente = await usuarios.findOne({ correoNormalizado });
    if (existente) {
      return res.status(409).json({ mensaje: "Ese correo ya está registrado." });
    }

    const claveHash = await bcrypt.hash(contrasena, 12);
    const resultado = await usuarios.insertOne({
      nombre,
      correo,
      correoNormalizado,
      claveHash,
      activo: true,
      creadoEn: new Date()
    });

    const userId = resultado.insertedId.toString();
    const inventarioInicial = PRODUCTOS_BASE.map((item) => ({
      ...item,
      usuarioId: userId,
      creadoEn: new Date()
    }));
    await productos.insertMany(inventarioInicial);

    return res.status(201).json({ mensaje: "Cuenta creada con éxito. Ahora puedes iniciar sesión." });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ mensaje: "Ese correo ya está registrado." });
    }
    console.error("POST /api/registro:", error.message);
    return res.status(500).json({ mensaje: "Error interno al registrar el usuario." });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const correoNormalizado = String(req.body?.correo || "").trim().toLowerCase();
    const contrasena = req.body?.contrasena;

    if (!correoNormalizado || typeof contrasena !== "string" || !contrasena) {
      return res.status(400).json({ mensaje: "Completa correo y contraseña." });
    }

    const persona = await usuarios.findOne({ correoNormalizado });
    if (!persona) {
      return res.status(401).json({ mensaje: "Correo o contraseña incorrectos." });
    }
    if (!persona.activo) {
      return res.status(403).json({ mensaje: "Esta cuenta está desactivada." });
    }

    const coincide = await bcrypt.compare(contrasena, persona.claveHash);
    if (!coincide) {
      return res.status(401).json({ mensaje: "Correo o contraseña incorrectos." });
    }

    const token = jwt.sign(
      { sub: persona._id.toString() },
      JWT_SECRET,
      {
        algorithm: "HS256",
        issuer: JWT_OPCIONES.issuer,
        audience: JWT_OPCIONES.audience,
        expiresIn: "1h"
      }
    );

    return res.json({
      mensaje: "Inicio de sesión exitoso.",
      token,
      tokenType: "Bearer",
      usuario: {
        nombre: persona.nombre,
        correo: persona.correo
      }
    });
  } catch (error) {
    console.error("POST /api/login:", error.message);
    return res.status(500).json({ mensaje: "Error interno al iniciar sesión." });
  }
});


app.get("/api/perfil", requireJWT, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.auth.userId)) {
      return res.status(401).json({ mensaje: "Identificador de usuario inválido." });
    }

    const persona = await usuarios.findOne(
      { _id: new ObjectId(req.auth.userId) },
      { projection: { claveHash: 0 } }
    );

    if (!persona) {
      return res.status(404).json({ mensaje: "Usuario no encontrado." });
    }

    return res.json({
      id: persona._id.toString(),
      nombre: persona.nombre,
      correo: persona.correo,
      activo: persona.activo
    });
  } catch (error) {
    console.error("GET /api/perfil:", error.message);
    return res.status(500).json({ mensaje: "Error al obtener el perfil." });
  }
});

app.get("/api/productos", requireJWT, async (req, res) => {
  try {
    const lista = await productos
      .find({ usuarioId: req.auth.userId })
      .sort({ codigo: 1, _id: 1 })
      .toArray();

    const formateados = lista.map((p) => ({
      _id: p._id.toString(),
      id: p.codigo,
      nombre: p.nombre,
      categoria: p.categoria,
      cantidad: p.cantidad,
      precio: p.precio,
      unidades_vendidas: p.unidades_vendidas || 0,
      ingresos: p.ingresos || 0,
      ganancia: p.ganancia || 0
    }));

    return res.json(formateados);
  } catch (error) {
    console.error("GET /api/productos:", error.message);
    return res.status(500).json({ mensaje: "No se pudieron cargar los productos." });
  }
});

app.post("/api/productos", requireJWT, async (req, res) => {
  try {
    const nombre = String(req.body?.nombre || "").trim();
    const categoria = String(req.body?.categoria || "").trim();
    const cantidad = Number(req.body?.cantidad);
    const precio = Number(req.body?.precio);
    const costoInput = req.body?.costo !== undefined && req.body?.costo !== "" ? Number(req.body.costo) : Math.round(precio * 0.7);

    if (!nombre || !categoria) {
      return res.status(400).json({ mensaje: "Nombre y categoría son obligatorios." });
    }
    if (!Number.isFinite(cantidad) || cantidad < 0) {
      return res.status(400).json({ mensaje: "La cantidad debe ser un número mayor o igual a 0." });
    }
    if (!Number.isFinite(precio) || precio <= 0) {
      return res.status(400).json({ mensaje: "El precio debe ser mayor a 0." });
    }

    const totalActual = await productos.countDocuments({ usuarioId: req.auth.userId });
    const nuevoProducto = {
      usuarioId: req.auth.userId,
      codigo: totalActual + 1,
      nombre,
      categoria,
      cantidad,
      precio,
      costo: costoInput,
      unidades_vendidas: 0,
      ingresos: 0,
      ganancia: 0,
      creadoEn: new Date()
    };

    const resultado = await productos.insertOne(nuevoProducto);
    return res.status(201).json({
      mensaje: "Producto agregado al inventario.",
      producto: {
        _id: resultado.insertedId.toString(),
        id: nuevoProducto.codigo,
        ...nuevoProducto
      }
    });
  } catch (error) {
    console.error("POST /api/productos:", error.message);
    return res.status(500).json({ mensaje: "No se pudo guardar el producto." });
  }
});

app.patch("/api/productos/:id/venta", requireJWT, async (req, res) => {
  try {
    const { id } = req.params;
    const unidades = Number(req.body?.unidades);

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ mensaje: "ID de producto inválido." });
    }
    if (!Number.isInteger(unidades) || unidades <= 0) {
      return res.status(400).json({ mensaje: "Debes vender al menos 1 unidad entera." });
    }

    const producto = await productos.findOne({ _id: new ObjectId(id) });
    if (!producto) {
      return res.status(404).json({ mensaje: "Producto no encontrado." });
    }

  
    if (producto.usuarioId !== req.auth.userId) {
      return res.status(403).json({ mensaje: "No tienes permiso para modificar este producto." });
    }

    if (producto.cantidad < unidades) {
      return res.status(400).json({ mensaje: `Stock insuficiente (disponible: ${producto.cantidad}).` });
    }

    const ingresoVenta = producto.precio * unidades;
    const costoUnitario = Number.isFinite(producto.costo) ? producto.costo : Math.round(producto.precio * 0.7);
    const gananciaVenta = (producto.precio - costoUnitario) * unidades;

    await productos.updateOne(
      { _id: producto._id },
      {
        $inc: {
          cantidad: -unidades,
          unidades_vendidas: unidades,
          ingresos: ingresoVenta,
          ganancia: gananciaVenta
        }
      }
    );

    return res.json({ mensaje: `Venta registrada (${unidades} unid. de ${producto.nombre}).` });
  } catch (error) {
    console.error("PATCH /api/productos/:id/venta:", error.message);
    return res.status(500).json({ mensaje: "Error al registrar la venta." });
  }
});

async function iniciar() {
  await cliente.connect();
  const db = cliente.db(DB_NAME);
  usuarios = db.collection("usuarios");
  productos = db.collection("productos");

  await usuarios.createIndex({ correoNormalizado: 1 }, { unique: true });
  await productos.createIndex({ usuarioId: 1 });

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`API MarketOps escuchando en http://127.0.0.1:${PORT}`);
  });
}

iniciar().catch((error) => {
  console.error("No se pudo iniciar la API:", error.message);
  process.exit(1);
});
