
// =============================================
// EDIFICIOS ECHESORTU - SUPABASE
// =============================================

const SUPABASE_URL = "https://japxglfqpkavspdwpdio.supabase.co";
const SUPABASE_KEY = "sb_publishable_My1HhUNmI6EaZUSvVMxmtw__b28x-cg";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

let usuarioActual = null;
let edificioActual = null;
let edificios = [];
let esAdministrador = false;

// =============================================
// ELEMENTOS
// =============================================

const loginScreen = document.getElementById("loginScreen");
const appScreen = document.getElementById("appScreen");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");

const buildingsList = document.getElementById("buildingsList");
const adminBuildingsList = document.getElementById("adminBuildingsList");
const usersList = document.getElementById("usersList");
const searchInput = document.getElementById("searchInput");

const totalEdificios = document.getElementById("totalEdificios");
const totalTimbres = document.getElementById("totalTimbres");

const adminNavigation = document.getElementById("adminNavigation");
const roleBadge = document.getElementById("roleBadge");

const buildingForm = document.getElementById("buildingForm");
const buildingMessage = document.getElementById("buildingMessage");
const editingBuildingId = document.getElementById("editingBuildingId");
const buildingFormTitle = document.getElementById("buildingFormTitle");
const cancelEdit = document.getElementById("cancelEdit");

const userForm = document.getElementById("userForm");
const userMessage = document.getElementById("userMessage");
const editingUserId = document.getElementById("editingUserId");
const userFormTitle = document.getElementById("userFormTitle");
const cancelUserEdit = document.getElementById("cancelUserEdit");

// =============================================
// FUNCIONES GENERALES
// =============================================

function mostrarError(error, contexto) {
    console.error(contexto, error);
    return error?.message || "Ocurrió un error inesperado.";
}

function mostrarLogin(mensaje = "") {
    appScreen.hidden = true;
    loginScreen.hidden = false;
    loginMessage.textContent = mensaje;
}

function mostrarAplicacion() {
    loginScreen.hidden = true;
    appScreen.hidden = false;
}

function obtenerNombreUsuario() {
    const email = usuarioActual?.email || "usuario";
    return email.split("@")[0];
}

// =============================================
// AUTENTICACION
// =============================================

loginForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    loginMessage.textContent = "Ingresando...";

    const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        loginMessage.textContent = "No se pudo iniciar sesión. Revisá el correo y la contraseña.";
        console.error(error);
        return;
    }

    await ingresarUsuario(data.user);
});

async function ingresarUsuario(usuario) {
    usuarioActual = usuario;

    // Comprobar si el usuario es administrador.
    const { data: admin, error } = await supabaseClient
        .from("administradores")
        .select("user_id")
        .eq("user_id", usuario.id)
        .maybeSingle();

    if (error) {
        console.error("Error al comprobar permisos:", error);
        await supabaseClient.auth.signOut();
        usuarioActual = null;
        mostrarLogin("No se pudieron comprobar tus permisos. Intentá nuevamente.");
        return;
    }

    esAdministrador = Boolean(admin);

    configurarCuenta();

    try {
        await cargarEdificios();
        mostrarAplicacion();
        mostrarPagina("buildingsPage");
    } catch (errorCarga) {
        console.error(errorCarga);
        await supabaseClient.auth.signOut();
        usuarioActual = null;
        mostrarLogin("No se pudieron cargar los edificios. Revisá la conexión y los permisos.");
    }
}

document.getElementById("forgotPassword").addEventListener("click", async function() {
    const email = document.getElementById("email").value.trim();

    if (!email) {
        alert("Primero ingresá tu correo electrónico.");
        return;
    }

    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin
    });

    if (error) {
        alert("No se pudo enviar el correo: " + error.message);
        return;
    }

    alert("Si el correo está registrado, recibirás un mensaje para recuperar tu contraseña.");
});

// =============================================
// CONFIGURAR CUENTA
// =============================================

function configurarCuenta() {
    const nombre = obtenerNombreUsuario();
    const inicial = nombre.charAt(0).toUpperCase();
    const rol = esAdministrador ? "Administrador" : "Hermano";

    document.getElementById("sidebarUserName").textContent = nombre;
    document.getElementById("sidebarUserRole").textContent = rol;
    document.getElementById("userAvatar").textContent = inicial;

    document.getElementById("accountAvatar").textContent = inicial;
    document.getElementById("accountName").textContent = nombre;
    document.getElementById("accountEmail").textContent = usuarioActual.email;
    document.getElementById("accountRole").textContent = rol;

    roleBadge.textContent = rol;
    adminNavigation.hidden = !esAdministrador;
    document.getElementById("estadisticasAdmin").hidden = !esAdministrador;
}

// =============================================
// CERRAR SESION
// =============================================

async function cerrarSesion() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert("No se pudo cerrar la sesión: " + error.message);
        return;
    }

    usuarioActual = null;
    edificioActual = null;
    edificios = [];
    esAdministrador = false;

    loginForm.reset();
    mostrarLogin();
}

document.getElementById("logoutButton").addEventListener("click", cerrarSesion);
document.getElementById("accountLogout").addEventListener("click", cerrarSesion);

// =============================================
// NAVEGACION
// =============================================

const paginas = document.querySelectorAll(".page");
const botonesNavegacion = document.querySelectorAll(".nav-button");

function mostrarPagina(idPagina) {
    paginas.forEach(pagina => {
        pagina.hidden = pagina.id !== idPagina;
    });

    botonesNavegacion.forEach(boton => {
        boton.classList.toggle("active", boton.dataset.page === idPagina);
    });

    if (idPagina === "buildingsPage") {
        actualizarEstadisticas();
        mostrarEdificios();
    }

    if (idPagina === "adminPage" && esAdministrador) {
        mostrarAdministracionEdificios();
    }

    if (idPagina === "usersPage" && esAdministrador) {
        mostrarAvisoUsuarios();
    }
}

botonesNavegacion.forEach(boton => {
    boton.addEventListener("click", function() {
        const pagina = boton.dataset.page;

        if (
            (pagina === "adminPage" || pagina === "usersPage") &&
            !esAdministrador
        ) {
            return;
        }

        edificioActual = null;
        mostrarPagina(pagina);
    });
});

// =============================================
// CARGAR EDIFICIOS DESDE SUPABASE
// =============================================

async function cargarEdificios() {
    const { data, error } = await supabaseClient
        .from("edificios")
        .select(`
            id,
            direccion,
            total_timbres,
            timbres (
                id,
                numero,
                atendio,
                no_atendio,
                ultima_visita
            )
        `)
        .order("direccion", { ascending: true });

    if (error) {
        throw error;
    }

    edificios = (data || []).map(edificio => ({
        ...edificio,
        timbres: (edificio.timbres || []).sort(
            (a, b) => a.numero - b.numero
        )
    }));

    actualizarEstadisticas();
    mostrarEdificios();
}

// =============================================
// ESTADISTICAS Y LISTADO
// =============================================

function actualizarEstadisticas() {
    totalEdificios.textContent = edificios.length;

    totalTimbres.textContent = edificios.reduce(
        (total, edificio) => total + Number(edificio.total_timbres),
        0
    );
}

function mostrarEdificios() {
    buildingsList.replaceChildren();

    const busqueda = searchInput.value.trim().toLowerCase();

    const filtrados = edificios.filter(edificio =>
        edificio.direccion.toLowerCase().includes(busqueda)
    );

    if (!filtrados.length) {
        const mensaje = document.createElement("p");
        mensaje.className = "empty-state";
        mensaje.textContent = "No se encontraron edificios.";
        buildingsList.appendChild(mensaje);
        return;
    }

    filtrados.forEach(edificio => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "building-card";

        const direccion = document.createElement("h3");
        direccion.textContent = edificio.direccion;

        const cantidad = document.createElement("p");
        cantidad.textContent = edificio.total_timbres + " timbres registrados";

        const boton = document.createElement("button");
        boton.className = "open-building-button";
        boton.textContent = "Abrir edificio →";
        boton.addEventListener("click", () => abrirEdificio(edificio.id));

        tarjeta.append(direccion, cantidad, boton);
        buildingsList.appendChild(tarjeta);
    });
}

searchInput.addEventListener("input", mostrarEdificios);

// =============================================
// DETALLE DEL EDIFICIO
// =============================================

function abrirEdificio(id) {
    edificioActual = edificios.find(edificio => edificio.id === id);

    if (!edificioActual) return;

    document.getElementById("detailAddress").textContent =
        edificioActual.direccion;

    document.getElementById("detailTotal").textContent =
        edificioActual.total_timbres + " timbres";

    mostrarTimbres();
    mostrarPagina("buildingDetailPage");
}

document.getElementById("backToBuildings").addEventListener("click", function() {
    edificioActual = null;
    mostrarPagina("buildingsPage");
});

// =============================================
// TIMBRES Y REGISTRO DE VISITAS
// =============================================

function mostrarTimbres() {
    const lista = document.getElementById("timbresList");
    lista.replaceChildren();

    if (!edificioActual) return;

    edificioActual.timbres.forEach(timbre => {
        const fila = document.createElement("tr");

        const numero = document.createElement("td");
        numero.textContent = timbre.numero;

        const celdaAtendio = document.createElement("td");
        const checkAtendio = document.createElement("input");

        checkAtendio.type = "checkbox";
        checkAtendio.className = "status-checkbox";
        checkAtendio.checked = timbre.atendio;
        checkAtendio.setAttribute("aria-label", "Atendió");

        checkAtendio.addEventListener("change", async function() {
            const nuevoAtendio = checkAtendio.checked;

            checkAtendio.disabled = true;

            const { error } = await supabaseClient
                .from("timbres")
                .update({
                    atendio: nuevoAtendio,
                    no_atendio: nuevoAtendio ? false : timbre.no_atendio
                })
                .eq("id", timbre.id);

            if (error) {
                alert("No se pudo guardar el cambio: " + error.message);
                await actualizarDetalleEdificio();
                return;
            }

            timbre.atendio = nuevoAtendio;

            if (nuevoAtendio) {
                timbre.no_atendio = false;
            }

            mostrarTimbres();
        });

        celdaAtendio.appendChild(checkAtendio);

        const celdaNoAtendio = document.createElement("td");
        const checkNoAtendio = document.createElement("input");

        checkNoAtendio.type = "checkbox";
        checkNoAtendio.className = "status-checkbox no-attend";
        checkNoAtendio.checked = timbre.no_atendio;
        checkNoAtendio.setAttribute("aria-label", "No atendió");

        checkNoAtendio.addEventListener("change", async function() {
            const nuevoNoAtendio = checkNoAtendio.checked;

            checkNoAtendio.disabled = true;

            const { error } = await supabaseClient
                .from("timbres")
                .update({
                    no_atendio: nuevoNoAtendio,
                    atendio: nuevoNoAtendio ? false : timbre.atendio
                })
                .eq("id", timbre.id);

            if (error) {
                alert("No se pudo guardar el cambio: " + error.message);
                await actualizarDetalleEdificio();
                return;
            }

            timbre.no_atendio = nuevoNoAtendio;

            if (nuevoNoAtendio) {
                timbre.atendio = false;
            }

            mostrarTimbres();
        });

        celdaNoAtendio.appendChild(checkNoAtendio);

        const celdaVisita = document.createElement("td");
        celdaVisita.className = "visit-cell";

        const botonVisita = document.createElement("button");
        botonVisita.type = "button";
        botonVisita.className = "visit-button";
        botonVisita.textContent = "●";
        botonVisita.title = "Registrar fecha y hora";
        botonVisita.setAttribute("aria-label", "Registrar visita");

        botonVisita.addEventListener("click", async function() {
            botonVisita.disabled = true;

            const fecha = new Date().toISOString();

            const { error } = await supabaseClient
                .from("timbres")
                .update({ ultima_visita: fecha })
                .eq("id", timbre.id);

            if (error) {
                alert("No se pudo registrar la visita: " + error.message);
                await actualizarDetalleEdificio();
                return;
            }

            timbre.ultima_visita = fecha;
            mostrarTimbres();
        });

        if (timbre.ultima_visita) {
            const fecha = document.createElement("span");
            fecha.className = "visit-date";
            fecha.textContent = formatearFecha(timbre.ultima_visita);
            celdaVisita.appendChild(fecha);
        }

        celdaVisita.appendChild(botonVisita);

        fila.append(
            numero,
            celdaAtendio,
            celdaNoAtendio,
            celdaVisita
        );

        lista.appendChild(fila);
    });
}

async function actualizarDetalleEdificio() {
    const id = edificioActual?.id;

    if (!id) return;

    try {
        await cargarEdificios();
        abrirEdificio(id);
    } catch (error) {
        alert("No se pudo actualizar la información: " + error.message);
    }
}

function formatearFecha(fechaISO) {
    return new Intl.DateTimeFormat("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).format(new Date(fechaISO));
}

// =============================================
// ADMINISTRAR EDIFICIOS
// =============================================

function mostrarAdministracionEdificios() {
    if (!esAdministrador) return;

    adminBuildingsList.replaceChildren();

    if (!edificios.length) {
        const mensaje = document.createElement("p");
        mensaje.className = "empty-state";
        mensaje.textContent = "Todavía no hay edificios registrados.";
        adminBuildingsList.appendChild(mensaje);
        return;
    }

    edificios.forEach(edificio => {
        const fila = document.createElement("div");
        fila.className = "admin-building-row";

        const informacion = document.createElement("div");

        const direccion = document.createElement("strong");
        direccion.textContent = edificio.direccion;

        const cantidad = document.createElement("small");
        cantidad.textContent = edificio.total_timbres + " timbres";

        informacion.append(direccion, cantidad);

        const acciones = document.createElement("div");
        acciones.className = "admin-actions";

        const editar = document.createElement("button");
        editar.textContent = "Editar";
        editar.addEventListener("click", () => prepararEdicion(edificio.id));

        const eliminar = document.createElement("button");
        eliminar.textContent = "Eliminar";
        eliminar.className = "delete-admin-button";
        eliminar.addEventListener("click", () => eliminarEdificio(edificio.id));

        acciones.append(editar, eliminar);
        fila.append(informacion, acciones);

        adminBuildingsList.appendChild(fila);
    });
}

buildingForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    if (!esAdministrador) return;

    const direccion = document.getElementById("direccion").value.trim();
    const cantidad = Number(document.getElementById("timbres").value);
    const idEdicion = editingBuildingId.value;

    if (!direccion || !Number.isInteger(cantidad) || cantidad < 0) {
        buildingMessage.textContent = "Revisá los datos ingresados.";
        return;
    }

    const existe = edificios.some(item =>
        item.direccion.toLowerCase() === direccion.toLowerCase() &&
        String(item.id) !== idEdicion
    );

    if (existe) {
        buildingMessage.textContent = "Esa dirección ya está registrada.";
        return;
    }

    buildingMessage.textContent = "Guardando...";

    try {
        if (idEdicion) {
            await editarEdificio(idEdicion, direccion, cantidad);
            buildingMessage.textContent = "Edificio actualizado correctamente.";
        } else {
            await crearEdificio(direccion, cantidad);
            buildingMessage.textContent = "Edificio agregado correctamente.";
        }

        resetearFormularioEdificio();
        await cargarEdificios();
        mostrarAdministracionEdificios();

    } catch (error) {
        buildingMessage.textContent = "No se pudo guardar: " + mostrarError(
            error,
            "Error al guardar edificio:"
        );
    }
});

async function crearEdificio(direccion, cantidad) {
    const { data, error } = await supabaseClient
        .from("edificios")
        .insert({
            direccion,
            total_timbres: cantidad
        })
        .select("id")
        .single();

    if (error) throw error;

    if (cantidad > 0) {
        const nuevosTimbres = Array.from(
            { length: cantidad },
            (_, i) => ({
                edificio_id: data.id,
                numero: i + 1
            })
        );

        const resultado = await supabaseClient
            .from("timbres")
            .insert(nuevosTimbres);

        if (resultado.error) {
            // Intentar revertir el edificio si falló la creación de timbres.
            await supabaseClient
                .from("edificios")
                .delete()
                .eq("id", data.id);

            throw resultado.error;
        }
    }
}

async function editarEdificio(id, direccion, cantidad) {
    const edificio = edificios.find(item => String(item.id) === String(id));

    if (!edificio) {
        throw new Error("No se encontró el edificio.");
    }

    const anterior = edificio.timbres.length;

    if (cantidad < anterior && !confirm(
        "Al reducir la cantidad se eliminarán los timbres sobrantes. ¿Continuar?"
    )) {
        return;
    }

    const { error: errorEdificio } = await supabaseClient
        .from("edificios")
        .update({
            direccion,
            total_timbres: cantidad
        })
        .eq("id", id);

    if (errorEdificio) throw errorEdificio;

    if (cantidad > anterior) {
        const nuevosTimbres = Array.from(
            { length: cantidad - anterior },
            (_, i) => ({
                edificio_id: id,
                numero: anterior + i + 1
            })
        );

        const { error } = await supabaseClient
            .from("timbres")
            .insert(nuevosTimbres);

        if (error) throw error;
    }

    if (cantidad < anterior) {
        const { error } = await supabaseClient
            .from("timbres")
            .delete()
            .eq("edificio_id", id)
            .gt("numero", cantidad);

        if (error) throw error;
    }
}

function prepararEdicion(id) {
    const edificio = edificios.find(item => String(item.id) === String(id));

    if (!edificio) return;

    editingBuildingId.value = edificio.id;
    document.getElementById("direccion").value = edificio.direccion;
    document.getElementById("timbres").value = edificio.total_timbres;

    buildingFormTitle.textContent = "Editar edificio";
    cancelEdit.hidden = false;
    document.getElementById("direccion").focus();
}

function resetearFormularioEdificio() {
    buildingForm.reset();
    editingBuildingId.value = "";
    buildingFormTitle.textContent = "Agregar edificio";
    cancelEdit.hidden = true;
}

cancelEdit.addEventListener("click", resetearFormularioEdificio);

async function eliminarEdificio(id) {
    if (!esAdministrador) return;

    const edificio = edificios.find(item => String(item.id) === String(id));

    if (!edificio) return;

    if (!confirm(
        "¿Seguro que querés eliminar " + edificio.direccion +
        " y todos sus timbres?"
    )) {
        return;
    }

    const { error } = await supabaseClient
        .from("edificios")
        .delete()
        .eq("id", id);

    if (error) {
        alert("No se pudo eliminar el edificio: " + error.message);
        return;
    }

    if (edificioActual?.id === id) {
        edificioActual = null;
        mostrarPagina("buildingsPage");
    }

    await cargarEdificios();
    mostrarAdministracionEdificios();
}


// =============================================
// ADMINISTRACION DE USUARIOS
// =============================================

async function llamarFuncionUsuarios(body) {
    const { data, error } = await supabaseClient.functions.invoke(
        "administrar-usuarios",
        { body }
    );

    if (error) {
        throw new Error(
            data?.error || error.message || "No se pudo conectar con el servidor."
        );
    }

    if (data?.error) {
        throw new Error(data.error);
    }

    return data;
}

async function mostrarAvisoUsuarios() {
    if (!esAdministrador) return;

    userForm.hidden = false;

    const aviso = document.querySelector("#usersPage .notice-panel");

    if (aviso) {
        aviso.hidden = true;
    }

    await cargarUsuarios();
}

async function cargarUsuarios() {
    if (!esAdministrador) return;

    usersList.textContent = "Cargando usuarios...";

    try {
        const data = await llamarFuncionUsuarios({
            action: "listar"
        });

        usersList.replaceChildren();

        if (!data.usuarios || data.usuarios.length === 0) {
            const mensaje = document.createElement("p");
            mensaje.className = "empty-state";
            mensaje.textContent = "Todavía no hay usuarios registrados.";
            usersList.appendChild(mensaje);
            return;
        }

        data.usuarios.forEach(usuario => {
            const fila = document.createElement("div");
            fila.className = "admin-building-row";

            const informacion = document.createElement("div");

            const nombre = document.createElement("strong");
            nombre.textContent = usuario.nombre;

            const correo = document.createElement("small");
            correo.textContent = usuario.email || "Sin correo";

            const rol = document.createElement("small");
            rol.textContent = usuario.rol === "admin"
                ? "Administrador"
                : "Hermano";

            informacion.append(nombre, correo, rol);

            const acciones = document.createElement("div");
            acciones.className = "admin-actions";

             if (usuario.id !== usuarioActual.id) {
                const eliminar = document.createElement("button");
                eliminar.textContent = "Eliminar";
                eliminar.className = "delete-admin-button";

                eliminar.addEventListener("click", () => {
                    eliminarUsuario(usuario.id, usuario.nombre);
                });

                acciones.appendChild(eliminar);
            }

            fila.append(informacion, acciones);
            usersList.appendChild(fila);
        });

    } catch (error) {
        usersList.replaceChildren();

        const mensaje = document.createElement("p");
        mensaje.className = "message";
        mensaje.textContent = "Error al cargar usuarios: " + error.message;

        usersList.appendChild(mensaje);
    }
}

userForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    if (!esAdministrador) return;

    const nombre = document.getElementById("userName").value.trim();
    const email = document.getElementById("userEmail").value.trim();
    const password = document.getElementById("userPassword").value;
    const rol = document.getElementById("userRole").value;

    if (!nombre || !email || !password) {
        userMessage.textContent =
            "Completá el nombre, correo y contraseña.";
        return;
    }

    if (password.length < 6) {
        userMessage.textContent =
            "La contraseña debe tener al menos 6 caracteres.";
        return;
    }

    const boton = userForm.querySelector('button[type="submit"]');

    boton.disabled = true;
    userMessage.textContent = "Creando usuario...";

    try {
        const data = await llamarFuncionUsuarios({
            action: "crear",
            nombre,
            email,
            password,
            rol
        });

        userMessage.textContent =
            data.message || "Usuario creado correctamente.";

        userForm.reset();
        editingUserId.value = "";

        await cargarUsuarios();

    } catch (error) {
        userMessage.textContent =
            "No se pudo crear el usuario: " + error.message;

    } finally {
        boton.disabled = false;
    }
});

async function eliminarUsuario(id, nombre) {
    if (!esAdministrador) return;

    if (!confirm("¿Seguro que querés eliminar la cuenta de " + nombre + "?")) {
        return;
    }

    try {
        await llamarFuncionUsuarios({
            action: "eliminar",
            user_id: id
        });

        userMessage.textContent = "Usuario eliminado correctamente.";

        await cargarUsuarios();

    } catch (error) {
        alert("No se pudo eliminar el usuario: " + error.message);
    }
}

function resetearFormularioUsuario() {
    userForm.reset();
    editingUserId.value = "";
    userFormTitle.textContent = "Crear usuario";
    cancelUserEdit.hidden = true;
    userMessage.textContent = "";
}

cancelUserEdit.addEventListener("click", resetearFormularioUsuario);
// =============================================
// INICIO DE LA APLICACION
// =============================================
async function iniciarAplicacion() {
    mostrarLogin();

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) {
        console.error("Error al recuperar sesión:", error);
        return;
    }

    if (data.session?.user) {
        await ingresarUsuario(data.session.user);
    }
}

// =============================================
// CAMBIAR CONTRASEÑA
// =============================================

const changePasswordForm = document.getElementById("changePasswordForm");

if (changePasswordForm) {
    changePasswordForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const currentPassword = document.getElementById("currentPassword").value;
        const newPassword = document.getElementById("newPassword").value;
        const confirmPassword = document.getElementById("confirmPassword").value;
        const passwordMessage = document.getElementById("passwordMessage");

        if (newPassword.length < 6) {
            passwordMessage.textContent =
                "La nueva contraseña debe tener al menos 6 caracteres.";
            return;
        }

        if (newPassword !== confirmPassword) {
            passwordMessage.textContent =
                "Las nuevas contraseñas no coinciden.";
            return;
        }

        passwordMessage.textContent = "Verificando contraseña actual...";

        try {
            const { data: userData, error: userError } =
                await supabaseClient.auth.getUser();

            if (userError || !userData.user?.email) {
                throw new Error("No se pudo identificar tu cuenta.");
            }

            const { error: loginError } =
                await supabaseClient.auth.signInWithPassword({
                    email: userData.user.email,
                    password: currentPassword
                });

            if (loginError) {
                throw new Error("La contraseña actual es incorrecta.");
            }

            passwordMessage.textContent = "Actualizando contraseña...";

            const { error: updateError } =
                await supabaseClient.auth.updateUser({
                    password: newPassword
                });

            if (updateError) {
                throw updateError;
            }

            passwordMessage.textContent =
                "¡Contraseña actualizada correctamente!";

            changePasswordForm.reset();

        } catch (error) {
            passwordMessage.textContent =
                "No se pudo cambiar la contraseña: " + error.message;
        }
    });
}

iniciarAplicacion();
