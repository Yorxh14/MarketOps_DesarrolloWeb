const TOKEN_KEY = "marketops_token";
const USER_KEY = "marketops_usuario";

function obtenerToken() {
    return localStorage.getItem(TOKEN_KEY) || "";
}

function guardarSesion(token, usuario) {
    localStorage.setItem(TOKEN_KEY, token);
    if (usuario) {
        localStorage.setItem(USER_KEY, JSON.stringify(usuario));
    }
}

function cerrarSesion() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.location.href = "sesion.html";
}

function obtenerUsuarioLocal() {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch {
        return null;
    }
}

async function fetchProtegido(url, opciones = {}) {
    const token = obtenerToken();
    if (!token) {
        cerrarSesion();
        throw new Error("Debes iniciar sesión para acceder.");
    }

    const headers = {
        ...(opciones.headers || {}),
        Authorization: "Bearer " + token
    };

    const respuesta = await fetch(url, { ...opciones, headers });
    const datos = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 401) {
        cerrarSesion();
        throw new Error(datos.mensaje || "Tu sesión expiró. Inicia sesión nuevamente.");
    }

    if (!respuesta.ok) {
        throw new Error(datos.mensaje || "Error HTTP " + respuesta.status);
    }

    return datos;
}

function normalizar(texto) {
    return (texto || "").toString().toLowerCase().trim();
}

function clp(valor) {
    return "$" + Number(valor || 0).toLocaleString("es-CL");
}

// INICIO DE SESIÓN

function sesionApp() {
    return {
        correo: "",
        contrasena: "",
        errorCorreo: "",
        errorContra: "",
        mensajeGeneral: "",
        cargando: false,
        verPass: false,

        init() {
            if (obtenerToken()) {
                window.location.href = "index.html";
            }
        },

        tipoDeInput() {
            return this.verPass ? "text" : "password";
        },

        async validarLogin() {
            this.errorCorreo = "";
            this.errorContra = "";
            this.mensajeGeneral = "";

            let esValido = true;
            if (!this.correo.includes("@") || !this.correo.includes(".")) {
                this.errorCorreo = "Escribe un correo electrónico válido";
                esValido = false;
            }
            if (this.contrasena.trim() === "") {
                this.errorContra = "La contraseña no puede estar vacía";
                esValido = false;
            }
            if (!esValido) return;

            this.cargando = true;
            try {
                const respuesta = await fetch("/api/login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        correo: this.correo.trim(),
                        contrasena: this.contrasena
                    })
                });
                const datos = await respuesta.json();
                if (!respuesta.ok) {
                    this.mensajeGeneral = datos.mensaje || "Credenciales incorrectas";
                    return;
                }

                guardarSesion(datos.token, datos.usuario);
                window.location.href = "index.html";
            } catch (error) {
                this.mensajeGeneral = "No se pudo conectar con el servidor.";
            } finally {
                this.cargando = false;
            }
        }
    };
}


// REGISTRO DE CUENTA

function registroApp() {
    return {
        nombre: "",
        correo: "",
        contrasena: "",
        mensajeExito: "",
        mensajeError: "",
        cargando: false,
        verPass: false,

        tipoDeInput() {
            return this.verPass ? "text" : "password";
        },

        async registrar() {
            this.mensajeExito = "";
            this.mensajeError = "";

            if (this.nombre.trim().length < 2) {
                this.mensajeError = "El nombre debe tener al menos 2 caracteres.";
                return;
            }
            if (!this.correo.includes("@") || !this.correo.includes(".")) {
                this.mensajeError = "Ingresa un correo electrónico válido.";
                return;
            }
            if (this.contrasena.length < 8) {
                this.mensajeError = "La contraseña debe tener mínimo 8 caracteres.";
                return;
            }

            this.cargando = true;
            try {
                const respuesta = await fetch("/api/registro", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        nombre: this.nombre.trim(),
                        correo: this.correo.trim(),
                        contrasena: this.contrasena
                    })
                });
                const datos = await respuesta.json();
                if (!respuesta.ok) {
                    this.mensajeError = datos.mensaje || "No se pudo crear la cuenta.";
                    return;
                }

                this.mensajeExito = datos.mensaje || "Cuenta creada. Redirigiendo al login...";
                this.nombre = "";
                this.correo = "";
                this.contrasena = "";
                setTimeout(() => {
                    window.location.href = "sesion.html";
                }, 1200);
            } catch (error) {
                this.mensajeError = "Error de conexión con el servidor.";
            } finally {
                this.cargando = false;
            }
        }
    };
}


// DASHBOARD 

let grafico = null;

function dashboard() {
    return {
        productos: [],
        usuario: obtenerUsuarioLocal(),
        cargando: true,
        error: "",

        async init() {
            if (!obtenerToken()) {
                window.location.href = "sesion.html";
                return;
            }
            try {
                const [perfil, lista] = await Promise.all([
                    fetchProtegido("/api/perfil"),
                    fetchProtegido("/api/productos")
                ]);
                this.usuario = perfil;
                this.productos = lista;
                this.dibujarGrafico();
            } catch (e) {
                this.error = e.message;
            } finally {
                this.cargando = false;
            }
        },

        cerrarSesion,

        get totalVentas() {
            return this.productos.reduce((suma, v) => suma + (v.ingresos || 0), 0);
        },

        get populares() {
            return [...this.productos]
                .sort((a, b) => (b.unidades_vendidas || 0) - (a.unidades_vendidas || 0))
                .slice(0, 9);
        },

        get pocoStock() {
            return [...this.productos]
                .sort((a, b) => a.cantidad - b.cantidad)
                .slice(0, 9);
        },

        get porCategoria() {
            const grupos = {};
            for (const v of this.productos) {
                grupos[v.categoria] = grupos[v.categoria] || { ingresos: 0, ganancia: 0 };
                grupos[v.categoria].ingresos += v.ingresos || 0;
                grupos[v.categoria].ganancia += v.ganancia || 0;
            }
            return grupos;
        },

        dibujarGrafico() {
            const grupos = this.porCategoria;
            const categorias = Object.keys(grupos);
            const canvas = document.getElementById("migrafico");
            if (!canvas) return;
            if (grafico) grafico.destroy();

            grafico = new Chart(canvas, {
                type: "bar",
                data: {
                    labels: categorias,
                    datasets: [
                        {
                            label: "Facturación",
                            data: categorias.map(c => grupos[c].ingresos),
                            backgroundColor: "rgb(7, 110, 255)"
                        },
                        {
                            label: "Ganancia",
                            data: categorias.map(c => grupos[c].ganancia),
                            backgroundColor: "rgb(25, 135, 84)"
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: { callback: valor => clp(valor) }
                        }
                    },
                    plugins: {
                        tooltip: {
                            callbacks: {
                                label: ctx => ctx.dataset.label + ": " + clp(ctx.parsed.y)
                            }
                        }
                    }
                }
            });
        }
    };
}


// INVENTARIO (inventario.html)

function inventario() {
    return {
        productos: [],
        usuario: obtenerUsuarioLocal(),
        busqueda: "",
        categoria: "todos",
        cargando: true,
        error: "",
        exito: "",
        mostrarAyuda: false,
        mostrarFormulario: false,
        guardando: false,
        nuevo: { nombre: "", categoria: "Alimentos", cantidad: 1, precio: 1000, costo: 700 },

        async init() {
            if (!obtenerToken()) {
                window.location.href = "sesion.html";
                return;
            }
            await this.cargarProductos();
        },

        cerrarSesion,

        async cargarProductos() {
            this.cargando = true;
            this.error = "";
            try {
                this.productos = await fetchProtegido("/api/productos");
            } catch (e) {
                this.error = e.message;
            } finally {
                this.cargando = false;
            }
        },

        async agregarProducto() {
            this.error = "";
            this.exito = "";
            this.guardando = true;
            try {
                const resp = await fetchProtegido("/api/productos", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(this.nuevo)
                });
                this.exito = resp.mensaje;
                this.nuevo = { nombre: "", categoria: "Alimentos", cantidad: 1, precio: 1000, costo: 700 };
                this.mostrarFormulario = false;
                await this.cargarProductos();
            } catch (e) {
                this.error = e.message;
            } finally {
                this.guardando = false;
            }
        },

        async registrarVenta(producto) {
            this.error = "";
            this.exito = "";
            try {
                const resp = await fetchProtegido(`/api/productos/${producto._id}/venta`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ unidades: 1 })
                });
                this.exito = resp.mensaje;
                await this.cargarProductos();
            } catch (e) {
                this.error = e.message;
            }
        },

        get categorias() {
            return [...new Set(this.productos.map(p => p.categoria))];
        },

        get filtrados() {
            const texto = normalizar(this.busqueda);
            return this.productos.filter(p =>
                (this.categoria === "todos" || p.categoria === this.categoria) &&
                normalizar(p.nombre).includes(texto)
            );
        }
    };
}


// GANANCIAS
function ganancias() {
    return {
        registros: [],
        usuario: obtenerUsuarioLocal(),
        busqueda: "",
        categoria: "todos",
        cargando: true,
        error: "",

        async init() {
            if (!obtenerToken()) {
                window.location.href = "sesion.html";
                return;
            }
            try {
                this.registros = await fetchProtegido("/api/productos");
            } catch (e) {
                this.error = e.message;
            } finally {
                this.cargando = false;
            }
        },

        cerrarSesion,

        get categorias() {
            return [...new Set(this.registros.map(r => r.categoria))];
        },

        get filtrados() {
            const texto = normalizar(this.busqueda);
            return this.registros.filter(r =>
                (this.categoria === "todos" || r.categoria === this.categoria) &&
                normalizar(r.nombre).includes(texto)
            );
        },

        porcentaje(registro) {
            if (this.registros.length === 0) return 0;
            const mayor = Math.max(...this.registros.map(r => r.ganancia || 0), 1);
            return Math.round(((registro.ganancia || 0) / mayor) * 100);
        },

        colorBarra(registro) {
            const p = this.porcentaje(registro);
            if (p >= 66) return "bg-success";
            if (p >= 33) return "bg-warning";
            return "bg-danger";
        }
    };
}
