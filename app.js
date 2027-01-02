// =====================================================
// EDIFICIOS ECHESORTU - FRONTEND PARA EL NUEVO SUPABASE
// =====================================================

const SUPABASE_URL = "https://iewlhjahdnsfvcalgbfn.supabase.co";
const SUPABASE_KEY = "sb_publishable_sIpM2OnrINA2Tbs9QY5cZQ_M3X8Z43Q";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const paginas = [...document.querySelectorAll(".page")];
const botonesNav = [...document.querySelectorAll(".nav-button")];

const ROLES = {
  publicador: "Publicador",
  colaborador: "Colaborador",
  coordinador_territorios: "Coordinador de territorios",
  admin: "Administrador"
};
const ESTADOS = {
  atendio: "Atendió",
  no_atendio: "No atendió",
  no_visitar: "No visitar",
  pendiente: "Pendiente"
};

let usuarioActual = null;
let perfilActual = null;
let rolActual = "publicador";
let edificios = [];
let territorios = [];
let edificioActual = null;
let departamentoActual = null;
let borradorDepartamentos = [];
let historialCache = [];

const $ = id => document.getElementById(id);
const loginScreen = $("loginScreen");
const appScreen = $("appScreen");
const loginForm = $("loginForm");
const loginMessage = $("loginMessage");
const censusForm = $("censusForm");
const censusMessage = $("censusMessage");
const censusEditingId = $("censusEditingId");
const censusDraftDepartments = $("censusDraftDepartments");
const departmentModal = $("departmentModal");
const trackingTableBody = $("trackingTableBody");
const historyTableBody = $("historyTableBody");
const historySearch = $("historySearch");

function mensajeError(error) {
  console.error(error);
  return error?.message || "Ocurrió un error inesperado.";
}
function escapar(texto) {
  const el = document.createElement("span");
  el.textContent = texto ?? "";
  return el.innerHTML;
}
function fecha(valor) {
  if (!valor) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short", timeStyle: "short"
  }).format(new Date(valor));
}
function nombreActual() {
  return perfilActual?.nombre || usuarioActual?.email?.split("@")[0] || "Usuario";
}
function mostrarLogin(texto = "") {
  appScreen.hidden = true;
  loginScreen.hidden = false;
  loginMessage.textContent = texto;
}
function mostrarApp() {
  loginScreen.hidden = true;
  appScreen.hidden = false;
}
function estadoLegible(estado) { return ESTADOS[estado] || estado || "—"; }
function esCoordinadorOAdmin() { return ["coordinador_territorios", "admin"].includes(rolActual); }
function puedeCensarEdificios() { return ["colaborador", "coordinador_territorios", "admin"].includes(rolActual); }
function puedeCensarDepartamentos() { return ["colaborador", "coordinador_territorios", "admin"].includes(rolActual); }
function puedeRegistrarVisitas() {
  return ["publicador", "colaborador", "coordinador_territorios", "admin"].includes(rolActual);
}

// ---------------- AUTENTICACIÓN ----------------
loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const password = $("password").value;
  if (!password) return;
  const boton = loginForm.querySelector('button[type="submit"]');
  boton.disabled = true;
  loginMessage.textContent = "Ingresando...";
  try {
    const { data: acceso, error: resolverError } = await supabaseClient.functions.invoke(
      "administrar-usuarios",
      { body: { action: "resolver_login", password } }
    );
    if (resolverError) throw new Error(resolverError.message || "No se pudo verificar la contraseña.");
    if (!acceso?.email) throw new Error("No se pudo verificar la contraseña.");

    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: acceso.email,
      password
    });
    if (error) throw error;
    await ingresarUsuario(data.user);
  } catch (error) {
    console.error(error);
    loginMessage.textContent = "Contraseña incorrecta o todavía no asignada. Consultá al administrador.";
  } finally {
    boton.disabled = false;
  }
});

async function ingresarUsuario(usuario) {
  usuarioActual = usuario;
  const { data: perfil, error } = await supabaseClient
    .from("perfiles")
    .select("user_id,nombre,rol,creado_en")
    .eq("user_id", usuario.id)
    .maybeSingle();
  if (error) {
    mostrarLogin("No se pudo cargar tu perfil: " + mensajeError(error));
    await supabaseClient.auth.signOut();
    return;
  }
  if (!perfil) {
    mostrarLogin("Tu cuenta no tiene un perfil creado. Contactá al administrador.");
    await supabaseClient.auth.signOut();
    return;
  }
  perfilActual = perfil;
  rolActual = ROLES[perfil.rol] ? perfil.rol : "publicador";
  configurarCuenta();
  try {
    await cargarTerritorios();
    await cargarEdificios();
    mostrarApp();
    mostrarPagina("buildingsPage");
    mostrarSaludoInicio();
  } catch (errorCarga) {
    mostrarLogin("No se pudieron cargar los datos: " + mensajeError(errorCarga));
    await supabaseClient.auth.signOut();
    $("detailStatsRow").hidden = !esCoordinadorOAdmin();
  }
}

function mostrarSaludoInicio() {
  const pagina = $("buildingsPage");
  const encabezado = pagina?.querySelector(".page-heading");
  if (!encabezado) return;

  let estilos = document.getElementById("saludoInicioStyles");
  if (!estilos) {
    estilos = document.createElement("style");
    estilos.id = "saludoInicioStyles";
    estilos.textContent = `
      #buildingsPage .page-heading {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        justify-content: flex-start;
        gap: 0;
      }
      #buildingsPage .page-heading > div {
        width: 100%;
        text-align: left;
      }
      #saludoInicio {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        width: fit-content;
        max-width: 100%;
        margin: 0 0 18px 0;
        padding: 13px 20px;
        border: 1px solid #c9dfd1;
        border-left: 5px solid #347b59;
        border-radius: 16px;
        color: #263b30;
        background: linear-gradient(120deg, #eaf5ee 0%, #ffffff 100%);
        box-shadow: 0 5px 16px rgba(35, 83, 57, 0.09);
        font-size: clamp(18px, 2.2vw, 22px);
        line-height: 1.3;
        font-weight: 450;
        letter-spacing: -0.3px;
      }
      #saludoInicio::before {
        content: "👋";
        font-size: 22px;
        line-height: 1;
      }
      #saludoInicio strong {
        color: #205d3e;
        font-weight: 800;
      }
      @media (max-width: 600px) {
        #saludoInicio {
          padding: 11px 15px;
          margin-bottom: 15px;
          font-size: 18px;
          border-radius: 14px;
        }
      }
    `;
    document.head.appendChild(estilos);
  }

  let saludo = document.getElementById("saludoInicio");
  if (!saludo) {
    saludo = document.createElement("p");
    saludo.id = "saludoInicio";
    encabezado.prepend(saludo);
  }

  saludo.replaceChildren(document.createTextNode("Hola "));
  const nombre = document.createElement("strong");
  nombre.textContent = nombreActual();
  saludo.append(nombre, document.createTextNode("!"));
}

function configurarCuenta() {
  const nombre = nombreActual();
  const inicial = nombre.charAt(0).toUpperCase() || "U";
  const rolTexto = ROLES[rolActual];
  $("sidebarUserName").textContent = nombre;
  $("sidebarUserRole").textContent = rolTexto;
  $("userAvatar").textContent = inicial;
  $("accountAvatar").textContent = inicial;
  $("accountName").textContent = nombre;
  $("accountEmail").textContent = "Acceso mediante contraseña individual";
  $("accountRole").textContent = rolTexto;
  $("roleBadge").textContent = rolTexto;
  $("adminNavigation").hidden = rolActual !== "admin";
  $("changePasswordSection").hidden = rolActual !== "admin";
  $("statsRow").hidden = !esCoordinadorOAdmin();
  $("detailStatsRow").hidden = !esCoordinadorOAdmin();
  $("territoryAdminPanel").hidden = !esCoordinadorOAdmin();
  document.querySelectorAll(".nav-button[data-role]").forEach(boton => {
    const roles = boton.dataset.role.split(",");
    boton.hidden = !roles.includes(rolActual);
  });
  $("departmentHelpText").textContent = rolActual === "colaborador"
    ? "Tocá un departamento para marcar No visitar o restablecerlo a Pendiente."
    : ["publicador", "coordinador_territorios", "admin"].includes(rolActual)
      ? "Tocá un departamento para registrar una visita o actualizar su estado."
      : "Vista de consulta. Tu rol no permite registrar visitas.";
}

async function cerrarSesion() {
  const { error } = await supabaseClient.auth.signOut();
  if (error) return alert("No se pudo cerrar la sesión: " + error.message);
  usuarioActual = perfilActual = null;
  rolActual = "publicador";
  edificios = territorios = [];
  edificioActual = departamentoActual = null;
  borradorDepartamentos = [];
  historialCache = [];
  loginForm.reset();
  mostrarLogin();
}
$("accountLogout").addEventListener("click", cerrarSesion);

// ---------------- NAVEGACIÓN ----------------
function mostrarPagina(id) {
  paginas.forEach(p => p.hidden = p.id !== id);
  botonesNav.forEach(b => b.classList.toggle("active", b.dataset.page === id));
  if (id === "buildingsPage") mostrarEdificios();
  if (id === "censusPage") mostrarListadoCenso();
  if (id === "trackingPage") mostrarSeguimiento();
  if (id === "historyPage") cargarHistorial();
  if (id === "usersPage") cargarUsuarios();
  if (id === "territoryPage") mostrarTerritorios();
}
botonesNav.forEach(boton => boton.addEventListener("click", () => {
  const id = boton.dataset.page;
  if (boton.hidden) return;
  if (id === "censusPage" && !puedeCensarEdificios()) return;
  if (["trackingPage", "historyPage"].includes(id) && !esCoordinadorOAdmin()) return;
  if (id === "usersPage" && rolActual !== "admin") return;
  edificioActual = null;
  mostrarPagina(id);
}));

// ---------------- TERRITORIOS / EDIFICIOS ----------------
async function cargarTerritorios() {
  const { data, error } = await supabaseClient
    .from("territorios")
    .select("id,nombre,descripcion,activo")
    .order("nombre", { ascending: true });
  if (error) throw error;
  territorios = data || [];
  renderSelectTerritorios();
}
function renderSelectTerritorios(seleccionado = "") {
    const select = $("censusTerritorio");
    if (!select) return;

    select.replaceChildren();

    const inicial = document.createElement("option");
    inicial.value = "";
    inicial.textContent = "Seleccioná un territorio";
    select.appendChild(inicial);

    const territoriosOrdenados = territorios
        .filter(t => t.activo || String(t.id) === String(seleccionado))
        .sort((a, b) =>
            a.nombre.localeCompare(b.nombre, "es", { numeric: true })
        );

    territoriosOrdenados.forEach(t => {
        const op = document.createElement("option");
        op.value = t.id;
        op.textContent = t.nombre;
        select.appendChild(op);
    });

    select.value = seleccionado ? String(seleccionado) : "";
}
function nombreTerritorio(id) {
  return territorios.find(t => String(t.id) === String(id))?.nombre || "Sin territorio";
}
function mostrarTerritorios() {
  const cont = $("territoriesList");
  if (!cont) return;
  cont.replaceChildren();
  if (!territorios.length) { cont.textContent = "Todavía no hay territorios creados."; return; }
  const territoriosOrdenados = [...territorios].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es", { numeric: true })
);

territoriosOrdenados.forEach(t => {
    const fila = document.createElement("div"); fila.className = "admin-building-row";
    const info = document.createElement("div");
    const nombre = document.createElement("strong"); nombre.textContent = t.nombre;
    const desc = document.createElement("small"); desc.textContent = t.descripcion || (t.activo ? "Activo" : "Inactivo");
    info.append(nombre, desc); fila.appendChild(info);
    if (esCoordinadorOAdmin()) {
      const acciones = document.createElement("div"); acciones.className = "admin-actions";
      const editar = document.createElement("button"); editar.type = "button"; editar.className = "secondary-button"; editar.textContent = "Editar";
      editar.addEventListener("click", () => {
        $("territoryEditingId").value = t.id;
        $("territoryName").value = t.nombre;
        $("territoryDescription").value = t.descripcion || "";
        $("territoryFormTitle").textContent = "Editar territorio";
        $("cancelTerritoryEdit").hidden = false;
      });
      const activar = document.createElement("button"); activar.type = "button"; activar.className = "secondary-button"; activar.textContent = t.activo ? "Desactivar" : "Activar";
      activar.addEventListener("click", async () => {
        if (!confirm(`${t.activo ? "¿Desactivar" : "¿Activar"} ${t.nombre}?`)) return;
        const { error } = await supabaseClient.rpc("cambiar_estado_territorio", { p_territorio_id: t.id, p_activo: !t.activo });
        if (error) return alert("No se pudo cambiar el estado: " + error.message);
        await cargarTerritorios(); mostrarTerritorios();
      });
      const borrar = document.createElement("button");
borrar.type = "button";
borrar.className = "btn-delete";
borrar.textContent = "🗑️ Borrar";

borrar.addEventListener("click", async () => {
    if (!confirm(`¿Estás seguro de borrar definitivamente el territorio "${t.nombre}"? Esta acción no se puede deshacer.`)) return;

    const { error } = await supabaseClient.rpc("eliminar_territorio", {
        p_territorio_id: t.id
    });

    if (error) {
        return alert("No se pudo borrar el territorio: " + error.message);
    }

    alert("Territorio eliminado correctamente.");
    await cargarTerritorios();
    mostrarTerritorios();
});

acciones.append(editar, activar, borrar); 
      fila.appendChild(acciones);
    }
    cont.appendChild(fila);
  });
}
async function cargarEdificios() {
  const { data, error } = await supabaseClient
    .from("edificios")
    .select(`id,territorio_id,direccion,creado_en,departamentos(id,edificio_id,identificador,estado,ultima_visita,creado_en,actualizado_en)`)
    .is("eliminado_en", null)
    .order("direccion", { ascending: true });
  if (error) throw error;
  edificios = (data || []).map(e => ({
    ...e,
    departamentos: (e.departamentos || []).sort((a,b) => a.identificador.localeCompare(b.identificador, "es", {numeric:true}))
  }));
  actualizarEstadisticas();
  mostrarEdificios();
}
function avanceEdificio(edificio) {
  const deptos = edificio.departamentos || [];
  const total = deptos.length;
  const completados = deptos.filter(d => d.estado !== "pendiente").length;
  return { total, completados, pendientes: total - completados, porcentaje: total ? Math.round(completados * 100 / total) : 0 };
}
function actualizarEstadisticas() {
  const totalEd = edificios.length;
  const totalDep = edificios.reduce((n,e) => n + (e.departamentos?.length || 0), 0);
  const comp = edificios.reduce((n,e) => n + (e.departamentos || []).filter(d => d.estado !== "pendiente").length, 0);
  $("totalEdificios").textContent = totalEd;
  $("totalDepartamentos").textContent = totalDep;
  $("avanceGeneral").textContent = totalDep ? Math.round(comp * 100 / totalDep) + "%" : "0%";
}
function mostrarEdificios() {
  const contenedor = $("buildingsList");
  if (!contenedor) return;
  contenedor.replaceChildren();
  const filtro = ($("searchInput").value || "").trim().toLowerCase();
  const lista = edificios.filter(e => e.direccion.toLowerCase().includes(filtro));
  if (!lista.length) {
    const p = document.createElement("p");
    p.className = "empty-state";
    p.textContent = edificios.length ? "No se encontraron edificios." : "Todavía no hay edificios cargados.";
    contenedor.appendChild(p);
    return;
  }
  lista.forEach(edificio => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "building-card";

    const titulo = document.createElement("strong");
    titulo.textContent = edificio.direccion;

    boton.appendChild(titulo);

    boton.addEventListener("click", () => abrirEdificio(edificio.id));
    contenedor.appendChild(boton);
});
}
$("searchInput").addEventListener("input", mostrarEdificios);

function abrirEdificio(id) {
  edificioActual = edificios.find(e => String(e.id) === String(id));
  if (!edificioActual) return;
  $("detailAddress").textContent = edificioActual.direccion;
  $("detailTotal").textContent = nombreTerritorio(edificioActual.territorio_id);
  actualizarStatsDetalle();
  mostrarDepartamentos();
  $("detailStatsRow").hidden = !esCoordinadorOAdmin();
  mostrarPagina("buildingDetailPage");
}
function actualizarStatsDetalle() {
  const a = avanceEdificio(edificioActual || {departamentos:[]});
  $("detailTotalDepartamentos").textContent = a.total;
  $("detailCompletados").textContent = a.completados;
  $("detailPorcentaje").textContent = a.porcentaje + "%";
}
$("backToBuildings").addEventListener("click", () => mostrarPagina("buildingsPage"));

function mostrarDepartamentos() {
    const grid = $("departmentsGrid");
    grid.replaceChildren();

    const lista = edificioActual?.departamentos || [];
    $("noDepartmentsMessage").hidden = lista.length > 0;

    // Agrupar departamentos por piso
    const pisos = new Map();

    lista.forEach(depto => {
        const identificador = depto.identificador.trim().toUpperCase();
        const coincidencia = identificador.match(/^(\d+)[\s-]*([A-Z].*)$/i);

        const piso = coincidencia ? coincidencia[1].toUpperCase() : "Otros";

        if (!pisos.has(piso)) {
            pisos.set(piso, []);
        }

        pisos.get(piso).push(depto);
    });

    // Ordenar pisos de mayor a menor y PB al final
    const pisosOrdenados = [...pisos.entries()].sort((a, b) => {
        if (a[0] === "Otros") return 1;
        if (b[0] === "Otros") return -1;
        if (a[0] === "PB") return 1;
        if (b[0] === "PB") return -1;

        return Number(b[0]) - Number(a[0]);
    });

    pisosOrdenados.forEach(([piso, departamentos]) => {
        const fila = document.createElement("div");
        fila.className = "floor-row";

        const etiqueta = document.createElement("strong");
        etiqueta.className = "floor-label";
        etiqueta.textContent = piso === "PB"
            ? "PB"
            : piso === "Otros"
                ? "Otros"
                : `Piso ${piso}`;

        const contenedor = document.createElement("div");
        contenedor.className = "floor-departments";

        departamentos.sort((a, b) =>
            a.identificador.localeCompare(
                b.identificador,
                "es",
                { numeric: true }
            )
        );

        departamentos.forEach(depto => {
    const boton = document.createElement("button");
    boton.type = "button";

    const estado = String(depto.estado || "pendiente").trim().toLowerCase();

    boton.className = `department-button status-${estado}`;
    boton.textContent = depto.identificador;

    // Colores directos según el estado
    const colores = {
        atendio: {
            fondo: "#1F6B43",
            texto: "#FFFFFF"
        },
        no_atendio: {
            fondo: "#FFD54F",
            texto: "#333333"
        },
        no_visitar: {
            fondo: "#D93025",
            texto: "#FFFFFF"
        },
        pendiente: {
            fondo: "#EAEFEA",
            texto: "#555555"
        }
    };

    const color = colores[estado] || colores.pendiente;

    boton.style.setProperty("background-color", color.fondo, "important");
    boton.style.setProperty("color", color.texto, "important");

    boton.title = `${depto.identificador}: ${estadoLegible(estado)}`;
            boton.title = `${depto.identificador}: ${estadoLegible(depto.estado)}`;

            boton.addEventListener("click", () => {
                abrirModalDepartamento(depto);
            });

            contenedor.appendChild(boton);
        });

        fila.append(etiqueta, contenedor);
        grid.appendChild(fila);
    });
}


// ---------------- MODAL / VISITAS ----------------
function abrirModalDepartamento(depto) {
  departamentoActual = depto;

  $("modalDepartmentTitle").textContent = `Departamento ${depto.identificador}`;
  $("modalDepartmentSubtitle").textContent = edificioActual.direccion;
  $("modalLastVisit").textContent = "Última visita: " + fecha(depto.ultima_visita);
  $("modalMessage").textContent = "";

  const puedeRegistrar = puedeRegistrarVisitas();
  const puedeNoVisitar = ["colaborador", "coordinador_territorios", "admin"].includes(rolActual);
  const esNoVisitarProtegido = rolActual === "publicador" && depto.estado === "no_visitar";

  document.querySelectorAll(".status-option").forEach(b => {
    const estado = b.dataset.status;

    b.hidden = estado === "no_visitar" && rolActual === "publicador";

    b.disabled =
      esNoVisitarProtegido ||
      (estado === "no_visitar" && !puedeNoVisitar) ||
      (estado !== "no_visitar" && !puedeRegistrar);

    b.classList.toggle("active", estado === (depto.estado || "pendiente"));
  });

  if (esNoVisitarProtegido) {
    $("modalMessage").textContent =
      "Este departamento está marcado como No visitar y no puede modificarse desde una cuenta de publicador.";
  } else if (rolActual === "colaborador") {
    $("modalMessage").textContent =
      "Podés registrar visitas y marcar departamentos como No visitar.";
  } else if (!puedeRegistrar) {
    $("modalMessage").textContent =
      "Tu tipo de cuenta permite consultar, pero no registrar visitas.";
  }

  departmentModal.hidden = false;
}

function cerrarModalDepartamento() { departmentModal.hidden = true; departamentoActual = null; }
$("modalClose").addEventListener("click", cerrarModalDepartamento);
departmentModal.addEventListener("click", e => { if (e.target === departmentModal) cerrarModalDepartamento(); });
document.querySelectorAll(".status-option").forEach(boton => boton.addEventListener("click", async () => {
  if (!departamentoActual) return;

  const estado = boton.dataset.status;
  const estadoActual = departamentoActual.estado || "pendiente";

  const puedeRegistrar = puedeRegistrarVisitas();
  const puedeNoVisitar = ["colaborador", "coordinador_territorios", "admin"].includes(rolActual);

  if (rolActual === "publicador" && estadoActual === "no_visitar") {
    $("modalMessage").textContent = "No podés modificar un departamento marcado como No visitar.";
    return;
  }

  if (estado === "no_visitar" && !puedeNoVisitar) return;
  if (estado !== "no_visitar" && !puedeRegistrar) return;
  
  if (["atendio", "no_atendio"].includes(estado) && !puedeRegistrar) return;
  if (estado === "pendiente" && !["publicador", "colaborador", "coordinador_territorios", "admin"].includes(rolActual)) return;

  boton.disabled = true;
  $("modalMessage").textContent = "Guardando visita...";
  const departamentoId = departamentoActual.id;
  const edificioId = edificioActual.id;
  const { error } = await supabaseClient.rpc("registrar_visita", {
    p_departamento_id: departamentoId,
    p_estado: estado
  });
  boton.disabled = false;
  if (error) {
    $("modalMessage").textContent = "No se pudo guardar: " + mensajeError(error);
    return;
  }
  cerrarModalDepartamento();
  await cargarEdificios();
  edificioActual = edificios.find(e => String(e.id) === String(edificioId));
  if (edificioActual) {
    $("detailAddress").textContent = edificioActual.direccion;
    $("detailTotal").textContent = nombreTerritorio(edificioActual.territorio_id);
    actualizarStatsDetalle();
    mostrarDepartamentos();
  }
}));

// ---------------- CENSO: DEPARTAMENTOS ----------------

function renderBorradorDepartamentos() {
  censusDraftDepartments.replaceChildren();

  const edificioExistente = edificios.find(
    e => String(e.id) === String(censusEditingId.value)
  );

  const departamentosExistentes = edificioExistente?.departamentos || [];

  // Combinar departamentos existentes y nuevos
  const lista = [
    ...departamentosExistentes.map(d => ({
      ...d,
      esBorrador: false
    })),
    ...borradorDepartamentos.map(d => ({
      ...d,
      estado: "pendiente",
      esBorrador: true
    }))
  ];

  if (!lista.length) {
    const p = document.createElement("p");
    p.className = "empty-state";
    p.textContent = "Todavía no hay departamentos. Usá el generador o agregalos manualmente.";
    censusDraftDepartments.appendChild(p);
    return;
  }

  // Agrupar por piso, igual que en el detalle del edificio
  const pisos = new Map();

  lista.forEach(depto => {
    const identificador = depto.identificador.trim().toUpperCase();
    const coincidencia = identificador.match(/^(\d+)[\s-]*([A-Z].*)$/i);
    const piso = coincidencia ? coincidencia[1].toUpperCase() : "Otros";

    if (!pisos.has(piso)) pisos.set(piso, []);
    pisos.get(piso).push(depto);
  });

  // Ordenar pisos de mayor a menor y PB al final
  const pisosOrdenados = [...pisos.entries()].sort((a, b) => {
    if (a[0] === "Otros") return 1;
    if (b[0] === "Otros") return -1;
    if (a[0] === "PB") return 1;
    if (b[0] === "PB") return -1;
    return Number(b[0]) - Number(a[0]);
  });

  pisosOrdenados.forEach(([piso, departamentos]) => {
    const fila = document.createElement("div");
    fila.className = "floor-row";

    const etiqueta = document.createElement("strong");
    etiqueta.className = "floor-label";
    etiqueta.textContent = piso === "PB"
      ? "PB"
      : piso === "Otros"
        ? "Otros"
        : `Piso ${piso}`;

    const contenedor = document.createElement("div");
    contenedor.className = "floor-departments";

    departamentos.sort((a, b) =>
      a.identificador.localeCompare(b.identificador, "es", { numeric: true })
    );

    departamentos.forEach(depto => {
      const estado = depto.estado || "pendiente";

      const colores = {
        atendio: ["#1F6B43", "#FFFFFF"],
        no_atendio: ["#FFD54F", "#333333"],
        no_visitar: ["#D93025", "#FFFFFF"],
        pendiente: ["#EAEFEA", "#555555"]
      };

      const color = colores[estado] || colores.pendiente;

      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = `department-button status-${estado}`;
      boton.textContent = depto.identificador;
      boton.style.setProperty("background-color", color[0], "important");
      boton.style.setProperty("color", color[1], "important");

      if (depto.esBorrador) {
        const item = document.createElement("div");
        item.className = "census-preview-item";

        boton.title = "Tocá para editar el identificador";

        boton.addEventListener("click", () => {
          const nuevo = prompt(
            "Nuevo identificador del departamento:",
            depto.identificador
          );

          if (nuevo === null) return;

          const identificador = nuevo.trim().toUpperCase();

          if (!/^[A-Z0-9-]{1,12}$/.test(identificador)) {
            alert("Ingresá un identificador válido.");
            return;
          }

          const repetido = borradorDepartamentos.some(
            d => d !== depto &&
            d.identificador.toLowerCase() === identificador.toLowerCase()
          );

          const existente = departamentosExistentes.some(
            d => d.identificador.toLowerCase() === identificador.toLowerCase()
          );

          if (repetido || existente) {
            alert("Ese departamento ya existe en el edificio.");
            return;
          }

          depto.identificador = identificador;
          const coincidencia = identificador.match(/^(PB|\d+)/i);
          depto.piso = coincidencia
            ? (coincidencia[1].toUpperCase() === "PB" ? 0 : Number(coincidencia[1]))
            : depto.piso;

          renderBorradorDepartamentos();
        });

        const quitar = document.createElement("button");
        quitar.type = "button";
        quitar.className = "census-preview-remove";
        quitar.textContent = "×";
        quitar.title = "Quitar departamento";

        quitar.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();

  const indice = borradorDepartamentos.findIndex(
    d => d.identificador === depto.identificador &&
         d.piso === depto.piso
  );

  if (indice !== -1) {
    borradorDepartamentos.splice(indice, 1);
    renderBorradorDepartamentos();
  }
});

        item.append(boton, quitar);
        contenedor.appendChild(item);
      } else {
        // Los departamentos ya guardados son solo de vista previa
        boton.disabled = true;
        boton.title = `${depto.identificador}: ${estadoLegible(estado)}`;
        contenedor.appendChild(boton);
      }
    });

    fila.append(etiqueta, contenedor);
    censusDraftDepartments.appendChild(fila);
  });
}

function agregarDepartamentoManual() {
  const pisoTexto = $("manualDepartmentFloor").value.trim();
  const letrasTexto = $("manualDepartmentId").value.trim().toUpperCase();

  const esPlantaBaja = pisoTexto.toUpperCase() === "PB";
  const piso = esPlantaBaja ? 0 : Number(pisoTexto);

  if (!esPlantaBaja && (!Number.isInteger(piso) || piso < 0 || piso > 100)) {
    censusMessage.textContent = "Ingresá un piso válido o PB.";
    return;
  }

  if (!letrasTexto) {
    censusMessage.textContent = "Ingresá al menos un identificador.";
    return;
  }

  const letras = letrasTexto
    .split(",")
    .map(letra => letra.trim())
    .filter(Boolean);

  if (!letras.length || letras.some(letra => !/^[A-Z]$/.test(letra))) {
    censusMessage.textContent = "Ingresá letras separadas por comas. Ejemplo: A, B, C.";
    return;
  }

  if (new Set(letras).size !== letras.length) {
    censusMessage.textContent = "No repitas identificadores.";
    return;
  }

  const existentes = edificios.find(
    e => String(e.id) === String(censusEditingId.value)
  )?.departamentos || [];

  const identificadoresExistentes = new Set([
    ...existentes.map(d => d.identificador.toUpperCase()),
    ...borradorDepartamentos.map(d => d.identificador.toUpperCase())
  ]);

  const nuevos = letras.map(letra => ({
    piso,
    identificador: esPlantaBaja ? `PB${letra}` : `${piso}${letra}`
  }));

  const repetidos = nuevos.filter(d =>
    identificadoresExistentes.has(d.identificador)
  );

  if (repetidos.length) {
    censusMessage.textContent =
      `Ya existen: ${repetidos.map(d => d.identificador).join(", ")}.`;
    return;
  }

  borradorDepartamentos.push(...nuevos);

  $("manualDepartmentId").value = "";
  censusMessage.textContent =
    `Se agregaron ${nuevos.length} departamentos correctamente.`;

  renderBorradorDepartamentos();
}

$("addManualDepartment").addEventListener("click", agregarDepartamentoManual);
$("toggleManualDepartments").addEventListener("click", () => {
    const formulario = $("manualDepartmentForm");

    formulario.hidden = !formulario.hidden;

    $("toggleManualDepartments").textContent = formulario.hidden
        ? "+ Generar departamentos manualmente"
        : "− Ocultar carga manual";
});
$("quickGenerateFloors").addEventListener("click", () => {
  if (!puedeCensarDepartamentos()) {
    censusMessage.textContent = "Tu rol puede cargar edificios, pero no departamentos.";
    return;
  }

  const pisos = Number($("censusPisos").value);
  if (!Number.isInteger(pisos) || pisos < 1 || pisos > 100) {
    censusMessage.textContent = "Ingresá una cantidad de pisos válida (entre 1 y 100).";
    return;
  }

  const letras = [...document.querySelectorAll('input[name="censusLetras"]:checked')]
    .map(input => input.value);
  const incluirPB = $("censusPB").checked;
  if (letras.length === 0 && !incluirPB) {
    censusMessage.textContent = "Seleccioná al menos una letra o incluí la planta baja (PB).";
    return;
  }

  const existentes = edificios.find(e => String(e.id) === String(censusEditingId.value))?.departamentos || [];
  const identificadoresExistentes = new Set([
    ...existentes.map(d => String(d.identificador).toUpperCase()),
    ...borradorDepartamentos.map(d => String(d.identificador).toUpperCase())
  ]);
  const nuevos = [];

  if (incluirPB && !identificadoresExistentes.has("PB")) {
    nuevos.push({ piso: 0, identificador: "PB" });
    identificadoresExistentes.add("PB");
  }
  for (let piso = 1; piso <= pisos; piso++) {
    for (const letra of letras) {
      const identificador = `${piso}${letra}`;
      if (!identificadoresExistentes.has(identificador)) {
        nuevos.push({ piso, identificador });
        identificadoresExistentes.add(identificador);
      }
    }
  }

  borradorDepartamentos.push(...nuevos);
  censusMessage.textContent = nuevos.length
    ? `Se agregaron ${nuevos.length} departamentos al borrador.`
    : "Esos departamentos ya estaban cargados.";
  renderBorradorDepartamentos();
});
$("clearDepartmentsDraft").addEventListener("click", () => { borradorDepartamentos = []; renderBorradorDepartamentos(); });


// ---------------- CENSO: EDIFICIOS ----------------
censusForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!puedeCensarEdificios()) return;

  const direccion = $("censusDireccion").value.trim();
  const territorioId = Number($("censusTerritorio").value);
  const edificioIdActual = censusEditingId.value;

  if (!direccion || !territorioId) {
    censusMessage.textContent = "Completá la dirección y seleccioná un territorio.";
    return;
  }

  if (borradorDepartamentos.length && !puedeCensarDepartamentos()) {
    censusMessage.textContent = "Tu rol puede administrar edificios, pero no cargar departamentos.";
    return;
  }

  const submit = censusForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  censusMessage.textContent = "Comprobando si el edificio ya existe...";

  try {
    // Buscar todos los edificios activos
    const { data: edificiosExistentes, error: errorBusqueda } = await supabaseClient
      .from("edificios")
      .select("id,direccion")
      .is("eliminado_en", null);

    if (errorBusqueda) throw errorBusqueda;

    // Normalizar dirección: ignora mayúsculas, tildes y espacios repetidos
    const normalizarDireccion = texto =>
      String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();

    const direccionNormalizada = normalizarDireccion(direccion);

    // Comprobar si existe otro edificio con esa dirección
    const duplicado = (edificiosExistentes || []).find(e =>
      normalizarDireccion(e.direccion) === direccionNormalizada &&
      String(e.id) !== String(edificioIdActual)
    );

    if (duplicado) {
      censusMessage.textContent =
        `No se puede guardar: el edificio "${duplicado.direccion}" ya está registrado.`;
      $("censusDireccion").focus();
      return;
    }

    censusMessage.textContent = "Guardando edificio...";

    const { data: edificioId, error } = await supabaseClient.rpc("guardar_edificio", {
      p_direccion: direccion,
      p_territorio_id: territorioId,
      p_edificio_id: edificioIdActual ? Number(edificioIdActual) : null
    });

    if (error) throw error;

    const idReal = Number(edificioId);

    for (const d of borradorDepartamentos) {
      const { error: errorDepto } = await supabaseClient.rpc("guardar_departamento", {
        p_edificio_id: idReal,
        p_identificador: d.identificador,
        p_departamento_id: null
      });

      if (errorDepto) throw errorDepto;
    }

    censusMessage.textContent = "Edificio guardado correctamente.";

    resetearFormularioCenso();
    await cargarEdificios();
    mostrarListadoCenso();

  } catch (errorGuardar) {
    censusMessage.textContent = "No se pudo guardar: " + mensajeError(errorGuardar);
  } finally {
    submit.disabled = false;
  }
});

function prepararEdicionCenso(id) {
  if (!puedeCensarEdificios()) return;
  const edificio = edificios.find(e => String(e.id) === String(id));
  if (!edificio) return;
  censusEditingId.value = edificio.id;
  $("censusDireccion").value = edificio.direccion;
  renderSelectTerritorios(edificio.territorio_id);
  $("censusPisos").value = 1;
  document.querySelectorAll('input[name="censusLetras"]').forEach(input => input.checked = false);
  $("censusPB").checked = false;
  borradorDepartamentos = [];
  renderBorradorDepartamentos();
  $("censusFormTitle").textContent = "Editar edificio";
  $("censusCancelEdit").hidden = false;
  censusMessage.textContent = "Los departamentos existentes se conservan. Solo se agregarán los nuevos del borrador.";
  $("censusDireccion").focus();
}
function resetearFormularioCenso() {
  censusForm.reset();

  censusEditingId.value = "";
  $("censusFormTitle").textContent = "Nuevo edificio";
  $("censusCancelEdit").hidden = true;

  borradorDepartamentos = [];

  renderSelectTerritorios();
  renderBorradorDepartamentos();

  censusMessage.textContent = "";
  $("manualDepartmentFloor").value = "1";

  // Seleccionar A, B, C y D por defecto
  document.querySelectorAll('input[name="censusLetras"]').forEach(input => {
    input.checked = ["A", "B", "C", "D"].includes(input.value);
  });

  $("censusPB").checked = false;
}

$("censusCancelEdit").addEventListener("click", resetearFormularioCenso);
function mostrarListadoCenso() {
  const contenedor = $("censusBuildingsList");
  if (!contenedor) return;
  contenedor.replaceChildren();
  if (!puedeCensarEdificios()) return;
  if (!edificios.length) {
    const p = document.createElement("p"); p.className = "empty-state"; p.textContent = "Todavía no hay edificios."; contenedor.appendChild(p); return;
  }
edificios.forEach(e => {
    const fila = document.createElement("div"); fila.className = "admin-building-row";
    const info = document.createElement("div");
    const nombre = document.createElement("strong"); nombre.textContent = e.direccion;
    const detalle = document.createElement("small"); detalle.textContent = `${nombreTerritorio(e.territorio_id)} · ${e.departamentos.length} departamentos`;
    info.append(nombre, detalle);
    const acciones = document.createElement("div"); acciones.className = "admin-actions";
    const editar = document.createElement("button"); editar.type = "button"; editar.className = "secondary-button"; editar.textContent = "Editar";
    editar.addEventListener("click", () => prepararEdicionCenso(e.id));
    acciones.appendChild(editar);
    if (rolActual === "admin" || rolActual === "colaborador") {
      const eliminar = document.createElement("button");
      eliminar.type = "button";
      eliminar.className = "delete-admin-button";
      eliminar.textContent = "Eliminar";
      eliminar.addEventListener("click", async () => {
        const confirmado = confirm(`¿Querés eliminar el edificio ${e.direccion}?\n\nEl edificio dejará de aparecer en los listados, pero sus departamentos y su historial se conservarán.`);
        if (!confirmado) return;
        eliminar.disabled = true;
        try {
          const { error } = await supabaseClient.rpc("eliminar_edificio", { p_edificio_id: e.id });
          if (error) throw error;
          if (String(censusEditingId.value) === String(e.id)) resetearFormularioCenso();
          await cargarEdificios();
          mostrarListadoCenso();
          alert("El edificio se eliminó correctamente. Su historial quedó conservado.");
        } catch (err) {
          alert("No se pudo eliminar el edificio: " + mensajeError(err));
        } finally {
          eliminar.disabled = false;
        }
      });
      acciones.appendChild(eliminar);
    }
    fila.append(info, acciones); contenedor.appendChild(fila);
  });
}

// ---------------- SEGUIMIENTO ----------------
function mostrarSeguimiento() {
  trackingTableBody.replaceChildren();
  const orden = [...edificios].sort((a,b) => nombreTerritorio(a.territorio_id).localeCompare(nombreTerritorio(b.territorio_id)) || a.direccion.localeCompare(b.direccion));
  if (!orden.length) {
    const tr = document.createElement("tr"); const td = document.createElement("td"); td.colSpan = 6; td.textContent = "Todavía no hay edificios registrados."; tr.appendChild(td); trackingTableBody.appendChild(tr); return;
  }
  orden.forEach(e => {
    const a = avanceEdificio(e); const tr = document.createElement("tr");
    [e.direccion, nombreTerritorio(e.territorio_id), a.total, a.completados, a.pendientes, a.porcentaje + "%"].forEach(v => { const td = document.createElement("td"); td.textContent = v; tr.appendChild(td); });
    trackingTableBody.appendChild(tr);
  });
}

// ---------------- HISTORIAL ----------------

async function cargarHistorial() {
  if (!esCoordinadorOAdmin()) return;

  historyTableBody.replaceChildren();

  const { data, error } = await supabaseClient
    .from("historial_actividad")
    .select("id,edificio_id,departamento_id,usuario_id,accion,estado_anterior,estado_nuevo,detalle,creado_en")
    .order("creado_en", { ascending: false })
    .limit(500);

  if (error) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.textContent = "No se pudo cargar el historial: " + error.message;
    tr.appendChild(td);
    historyTableBody.appendChild(tr);
    return;
  }

  historialCache = data || [];

  // Obtener los identificadores de los usuarios
  const usuariosIds = [
    ...new Set(
      historialCache
        .map(registro => registro.usuario_id)
        .filter(Boolean)
    )
  ];

  // Buscar los nombres en la tabla perfiles
  let perfiles = [];

  if (usuariosIds.length) {
    const { data: datosPerfiles, error: errorPerfiles } =
      await supabaseClient
        .from("perfiles")
        .select("user_id,nombre")
        .in("user_id", usuariosIds);

    if (!errorPerfiles) {
      perfiles = datosPerfiles || [];
    } else {
      console.error("Error al buscar nombres:", errorPerfiles);
    }
  }

  // Asociar cada registro con el nombre correspondiente
  historialCache = historialCache.map(registro => {
    const perfil = perfiles.find(
      p => p.user_id === registro.usuario_id
    );

    return {
      ...registro,
      usuario_nombre: perfil?.nombre || "Usuario"
    };
  });

  renderHistorial();
}


function renderHistorial() {
  historyTableBody.replaceChildren();

  const filtro = (historySearch?.value || "").trim().toLowerCase();

  const lista = historialCache.filter(item => {
    const ed = edificios.find(e => e.id === item.edificio_id);
    const dep = ed?.departamentos.find(d => d.id === item.departamento_id);

    return [
      ed?.direccion,
      dep?.identificador,
      item.usuario_nombre,
      item.accion,
      item.detalle,
      estadoLegible(item.estado_anterior),
      estadoLegible(item.estado_nuevo)
    ].join(" ").toLowerCase().includes(filtro);
  });

  if (!lista.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.textContent = "No hay actividad registrada.";
    tr.appendChild(td);
    historyTableBody.appendChild(tr);
    return;
  }

  lista.forEach(item => {
    const ed = edificios.find(e => e.id === item.edificio_id);
    const dep = ed?.departamentos.find(d => d.id === item.departamento_id);

    const tr = document.createElement("tr");

    [
      fecha(item.creado_en),
      item.usuario_nombre || "Usuario",
      ed?.direccion || `Edificio #${item.edificio_id}`,
      dep?.identificador || (item.departamento_id ? `Depto #${item.departamento_id}` : "—"),
      estadoLegible(item.estado_anterior),
      estadoLegible(item.estado_nuevo)
    ].forEach(v => {
      const td = document.createElement("td");
      td.textContent = v;
      tr.appendChild(td);
    });

    historyTableBody.appendChild(tr);
  });
}

historySearch.addEventListener("input", renderHistorial);

// ---------------- ADMINISTRAR TERRITORIOS ----------------
$("territoryForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!esCoordinadorOAdmin()) return;
  const nombre = $("territoryName").value.trim();
  const descripcion = $("territoryDescription").value.trim() || null;
  const id = $("territoryEditingId").value;
  const msg = $("territoryMessage");
  if (!nombre) return msg.textContent = "Ingresá el nombre del territorio.";
  const { error } = await supabaseClient.rpc("guardar_territorio", {
    p_nombre: nombre,
    p_descripcion: descripcion,
    p_territorio_id: id ? Number(id) : null
  });
  if (error) { msg.textContent = "No se pudo guardar: " + error.message; return; }
  msg.textContent = "Territorio guardado correctamente.";
  resetearFormularioTerritorio();
  await cargarTerritorios();
  mostrarTerritorios();
});
function resetearFormularioTerritorio() {
  $("territoryForm").reset();
  $("territoryEditingId").value = "";
  $("territoryFormTitle").textContent = "Crear territorio";
  $("cancelTerritoryEdit").hidden = true;
}
$("cancelTerritoryEdit").addEventListener("click", resetearFormularioTerritorio);

// ---------------- ADMINISTRACIÓN DE USUARIOS ----------------
async function llamarFuncionUsuarios(body) {
  const { data, error } = await supabaseClient.functions.invoke(
    "administrar-usuarios",
    { body }
  );

  if (error) {
    let detalle = error.message || "Error al comunicarse con Supabase.";
    const respuesta = error.context;
    if (respuesta && typeof respuesta.clone === "function") {
      try {
        const cuerpo = await respuesta.clone().json();
        detalle = cuerpo.error || cuerpo.message || JSON.stringify(cuerpo);
      } catch {
        try { detalle = await respuesta.clone().text(); } catch {}
      }
    }
    throw new Error(detalle);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

function resetearFormularioUsuario() {
  $("userForm").reset();
  $("editingUserId").value = "";
  $("userPassword").disabled = false;
  $("userPassword").required = true;
  $("userPassword").placeholder = "Mínimo 8 caracteres";
  $("userFormTitle").textContent = "Crear usuario";
  $("userForm").querySelector('button[type="submit"]').textContent = "Crear usuario";
  $("cancelUserEdit").hidden = true;
  $("userMessage").textContent = "";
}

async function cargarUsuarios() {
  if (rolActual !== "admin") return;
  const cont = $("usersList");
  cont.textContent = "Cargando usuarios...";

  try {
    const data = await llamarFuncionUsuarios({ action: "listar" });
    const usuarios = data.usuarios || [];
    cont.replaceChildren();

    if (!usuarios.length) {
      cont.textContent = "Todavía no hay usuarios registrados.";
      return;
    }

    usuarios.forEach(u => {
      const fila = document.createElement("div");
      fila.className = "admin-building-row";
      const info = document.createElement("div");
      const nombre = document.createElement("strong");
      nombre.textContent = u.nombre || "Usuario";
      const acceso = document.createElement("small");
      acceso.textContent = u.login_habilitado ? "Contraseña asignada" : "Pendiente: asignar contraseña";
      const rol = document.createElement("small");
      rol.textContent = ROLES[u.rol] || u.rol || "Sin rol";
      info.append(nombre, acceso, rol);
      fila.appendChild(info);

      if (String(u.id) !== String(usuarioActual.id)) {
        const acciones = document.createElement("div");
        acciones.className = "admin-actions";

        const editar = document.createElement("button");
        editar.type = "button";
        editar.textContent = "Editar";
        editar.addEventListener("click", () => {
          $("editingUserId").value = u.id;
          $("userName").value = u.nombre || "";
          $("userRole").value = u.rol || "publicador";
          $("userPassword").value = "";
          $("userPassword").required = false;
          $("userPassword").placeholder = "Dejar vacío para conservar la actual";
          $("userPassword").disabled = false;
          $("userFormTitle").textContent = "Editar usuario";
          $("userForm").querySelector('button[type="submit"]').textContent = "Guardar cambios";
          $("cancelUserEdit").hidden = false;
          $("userMessage").textContent = "";
          $("userForm").scrollIntoView({ behavior: "smooth", block: "start" });
        });

        const eliminar = document.createElement("button");
        eliminar.type = "button";
        eliminar.className = "delete-admin-button";
        eliminar.textContent = "Eliminar";
        eliminar.addEventListener("click", async () => {
          if (!confirm(`¿Eliminar definitivamente la cuenta de ${u.nombre}?`)) return;
          eliminar.disabled = true;
          try {
            await llamarFuncionUsuarios({ action: "eliminar", user_id: u.id });
            await cargarUsuarios();
          } catch (error) {
            alert("No se pudo eliminar el usuario: " + error.message);
            eliminar.disabled = false;
          }
        });

        acciones.append(editar, eliminar);
        fila.appendChild(acciones);
      }
      cont.appendChild(fila);
    });
  } catch (error) {
    cont.textContent = "No se pudieron cargar los usuarios: " + error.message;
  }
}

$("userForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (rolActual !== "admin") return;

  const id = $("editingUserId").value;
  const nombre = $("userName").value.trim();
  const password = $("userPassword").value;
  const rol = $("userRole").value;
  const mensaje = $("userMessage");
  const boton = $("userForm").querySelector('button[type="submit"]');

  if (!nombre) return mensaje.textContent = "Ingresá el nombre del usuario.";
  if (!id && password.length < 8) return mensaje.textContent = "La contraseña debe tener al menos 8 caracteres.";
  if (id && password && password.length < 8) return mensaje.textContent = "La nueva contraseña debe tener al menos 8 caracteres.";
  if (!Object.prototype.hasOwnProperty.call(ROLES, rol)) return mensaje.textContent = "Seleccioná un permiso válido.";

  boton.disabled = true;
  mensaje.textContent = id ? "Guardando cambios..." : "Creando cuenta...";
  try {
    let resultado;
    if (id) {
      resultado = await llamarFuncionUsuarios({ action: "editar", user_id: id, nombre, rol, ...(password ? { password } : {}) });
    } else {
      resultado = await llamarFuncionUsuarios({ action: "crear", nombre, password, rol });
    }
    resetearFormularioUsuario();
    $("userMessage").textContent = resultado.message || (id ? "Usuario actualizado correctamente." : "Usuario creado correctamente.");
    await cargarUsuarios();
  } catch (error) {
    mensaje.textContent = "No se pudo guardar el usuario: " + error.message;
  } finally {
    boton.disabled = false;
  }
});

$("cancelUserEdit").addEventListener("click", resetearFormularioUsuario);

// ---------------- CAMBIAR CONTRASEÑA ----------------
$("changePasswordForm").addEventListener("submit", async event => {
  event.preventDefault();
  const actual = $("currentPassword").value;
  const nueva = $("newPassword").value;
  const repetir = $("confirmPassword").value;
  const msg = $("passwordMessage");
  const boton = $("changePasswordForm").querySelector('button[type="submit"]');
  if (nueva.length < 8) return msg.textContent = "La nueva contraseña debe tener al menos 8 caracteres.";
  if (nueva !== repetir) return msg.textContent = "Las contraseñas nuevas no coinciden.";
  boton.disabled = true;
  msg.textContent = "Actualizando contraseña...";
  try {
    await llamarFuncionUsuarios({ action: "cambiar_clave", current_password: actual, new_password: nueva });
    await supabaseClient.auth.signOut();
    usuarioActual = perfilActual = null;
    rolActual = "publicador";
    edificios = territorios = [];
    edificioActual = departamentoActual = null;
    borradorDepartamentos = [];
    historialCache = [];
    loginForm.reset();
    $("changePasswordForm").reset();
    mostrarLogin("Contraseña actualizada. Ahora ingresá solamente con tu nueva contraseña.");
  } catch (error) {
    msg.textContent = "No se pudo cambiar la contraseña: " + error.message;
  } finally {
    boton.disabled = false;
  }
});

// ---------------- INICIO ----------------
async function iniciarAplicacion() {
  mostrarLogin();
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) return console.error(error);
  if (data.session?.user) await ingresarUsuario(data.session.user);
}
renderBorradorDepartamentos();
iniciarAplicacion();
// ---------------- ESTILO AMPLIADO DE OPCIONES DE ESTADO ----------------
(function ampliarOpcionesEstado() {
  if (document.getElementById("statusOptionsLargeStyle")) return;

  const style = document.createElement("style");
  style.id = "statusOptionsLargeStyle";
  style.textContent = `
    /* Respeta el atributo hidden para ocultar opciones según el rol. */
    .status-options .status-option[hidden] {
      display: none !important;
    }

    .status-options .status-option {
      display: flex !important;
      align-items: center !important;
      gap: 14px !important;
      width: 100% !important;
      min-height: 58px !important;
      padding: 15px 18px !important;
      font-size: 16px !important;
      font-weight: 600 !important;
      text-align: left !important;
    }

    .status-options .status-option .dot {
      display: inline-block !important;
      width: 20px !important;
      height: 20px !important;
      min-width: 20px !important;
      min-height: 20px !important;
      flex: 0 0 20px !important;
      border-radius: 50% !important;
    }

    @media (max-width: 600px) {
      .status-options .status-option {
        min-height: 62px !important;
        padding: 16px 18px !important;
        font-size: 17px !important;
      }

      .status-options .status-option .dot {
        width: 22px !important;
        height: 22px !important;
        min-width: 22px !important;
        min-height: 22px !important;
        flex-basis: 22px !important;
      }
    }
  `;
  document.head.appendChild(style);
})();

// ---------------- ESTILOS DE VISTA PREVIA DEL CENSO ----------------
(function estilosVistaPreviaCenso() {
  if (document.getElementById("censusPreviewStyles")) return;

  const style = document.createElement("style");
  style.id = "censusPreviewStyles";

  style.textContent = `
    .census-preview-section {
      margin-top: 24px;
      padding: 18px;
      background: #f8faf8;
      border: 1px solid #e1e9e2;
      border-radius: 14px;
    }

    .census-preview-section h3 {
      margin: 0 0 8px;
    }

    .census-preview-grid {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 18px;
    }

    .census-preview-item {
      position: relative;
      display: inline-flex;
    }

    .census-preview-item .department-button {
      cursor: pointer;
    }

    .census-preview-remove {
      position: absolute;
      top: -8px;
      right: -8px;
      z-index: 2;
      width: 23px;
      height: 23px;
      padding: 0;
      border: 1px solid #ffffff;
      border-radius: 50%;
      background: #d93025;
      color: #ffffff;
      font-size: 17px;
      font-weight: bold;
      line-height: 20px;
      cursor: pointer;
    }

    .census-preview-grid .department-button:disabled {
      opacity: 1;
      cursor: default;
    }
  `;

  document.head.appendChild(style);
})();
