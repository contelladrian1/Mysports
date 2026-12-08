// script.js
// Interfaz: rutas por hash
// #inicio · #partidos[/jornada] · #clasificacion · #champions[/jornada | /clasificacion]
// #partido/ID · #equipos · #equipo/ID · #opiniones

const app = document.getElementById("app");
let vistaActual = 0; // identifica la última navegación para descartar respuestas antiguas

const ESTADOS = {
  FINISHED: "Final",
  SCHEDULED: "Programado",
  TIMED: "Programado",
  IN_PLAY: "En juego",
  PAUSED: "Descanso",
  POSTPONED: "Aplazado",
  SUSPENDED: "Suspendido",
  CANCELLED: "Cancelado"
};

// Nombres de las fases eliminatorias de Champions (no tienen número de jornada)
const ETAPAS = {
  LEAGUE_STAGE: "Fase de liga",
  PLAYOFFS: "Play-off",
  LAST_16: "Octavos de final",
  QUARTER_FINALS: "Cuartos de final",
  SEMI_FINALS: "Semifinales",
  FINAL: "Final"
};

const ETIQUETA_POS = {
  Goalkeeper: "Porteros",
  Defence: "Defensas",
  Midfield: "Centrocampistas",
  Offence: "Delanteros"
};
const ORDEN_POS = ["Goalkeeper", "Defence", "Midfield", "Offence", "Otros"];

/* ---------- Utilidades ---------- */

function esc(t) {
  return String(t ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function escudo(url) {
  return url ? `<img class="escudo" src="${esc(url)}" alt="" loading="lazy">` : "";
}

function fechaTexto(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("es-ES", {
    weekday: "short", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid"
  });
}

function marcador(p) {
  const f = p.score && p.score.fullTime;
  return f && f.home !== null && f.away !== null ? `${f.home} - ${f.away}` : "vs";
}

function edad(iso) {
  const hoy = new Date();
  const nac = new Date(iso);
  let e = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) e--;
  return e;
}

// Clave que identifica la jornada (número) o la fase (texto) de un partido
function claveJornada(p) {
  return p.matchday != null ? String(p.matchday) : (p.stage || "otra");
}

function etiquetaJornada(p) {
  if (p.matchday != null) return `Jornada ${p.matchday}`;
  return p.stage ? (ETAPAS[p.stage] || p.stage) : "Sin fase";
}

// Lista de jornadas/fases en el orden en que se disputan (partidos ya ordenados por fecha)
function listaJornadas(partidos) {
  const mapa = new Map();
  partidos.forEach(p => {
    const clave = claveJornada(p);
    if (!mapa.has(clave)) mapa.set(clave, { clave, etiqueta: etiquetaJornada(p) });
  });
  return [...mapa.values()];
}

// Ruta de la pantalla de jornada de una competición
function rutaJornada(comp, clave) {
  return comp === "champions" ? `champions/${clave}` : `partidos/${clave}`;
}

function pintar(html) {
  app.innerHTML = html;
}

function cargando() {
  pintar('<p class="cargando">Cargando datos…</p>');
}

function mostrarError(e) {
  pintar(`<div class="aviso">
    <h2>No se pudieron cargar los datos</h2>
    <p>${esc(e.message)}</p>
    <p>Comprueba que la variable <b>FOOTBALL_API_KEY</b> está configurada en Cloudflare Pages y que la web se ha desplegado de nuevo.</p>
  </div>`);
}

function tarjetaPartido(p) {
  const op = obtenerOpinion(p.id);
  const pendiente = ["SCHEDULED", "TIMED"].includes(p.status);
  return `<a class="partido" href="#partido/${p.id}">
    <div class="meta"><span>${etiquetaJornada(p)}</span><span>${fechaTexto(p.utcDate)}</span></div>
    <div class="fila">
      <span class="equipo">${escudo(p.homeTeam.crest)}<span>${esc(p.homeTeam.shortName || p.homeTeam.name)}</span></span>
      <span class="resultado">${marcador(p)}</span>
      <span class="equipo der"><span>${esc(p.awayTeam.shortName || p.awayTeam.name)}</span>${escudo(p.awayTeam.crest)}</span>
    </div>
    <div class="meta"><span>${ESTADOS[p.status] || esc(p.status)}</span>
      <span>${op ? "★ " + op.nota + "/5" : pendiente ? "" : "Sin opinión"}</span></div>
  </a>`;
}

function pestanasChampions(activa) {
  return `<nav class="pestanas">
    <a href="#champions" class="${activa === "partidos" ? "activa" : ""}">Partidos</a>
    <a href="#champions/clasificacion" class="${activa === "clasificacion" ? "activa" : ""}">Clasificación</a>
  </nav>`;
}

/* ---------- Datos de partido (busca en LaLiga y en Champions) ---------- */

async function buscarPartido(idPartido) {
  for (const [comp, c] of Object.entries(COMPETICIONES)) {
    try {
      const p = (await obtenerPartidos(c.codigo)).find(x => String(x.id) === String(idPartido));
      if (p) return { p, comp };
    } catch (_) { /* si la competición no está disponible, seguimos con la otra */ }
  }
  return null;
}

/* ---------- Vistas ---------- */

async function vistaInicio(id) {
  cargando();
  const partidos = await obtenerPartidos(COMPETICIONES.liga.codigo);
  if (id !== vistaActual) return;

  const ahora = Date.now();
  const proximos = partidos
    .filter(p => p.status !== "FINISHED" &&
      (new Date(p.utcDate) >= ahora || ["IN_PLAY", "PAUSED"].includes(p.status)))
    .slice(0, 6);
  const ultimos = partidos.filter(p => p.status === "FINISHED").slice(-6).reverse();

  pintar(`<h1>Inicio · ${CONFIG.nombre}</h1>
    <h2>Próximos partidos</h2>
    <div class="grid">${proximos.map(tarjetaPartido).join("") || '<p class="cargando">No hay próximos partidos.</p>'}</div>
    <h2>Últimos resultados</h2>
    <div class="grid">${ultimos.map(tarjetaPartido).join("") || '<p class="cargando">Aún no hay resultados.</p>'}</div>`);
}

// comp: "liga" o "champions". clave: jornada o fase elegida (opcional)
async function vistaPartidos(id, comp, clave) {
  cargando();
  const partidos = await obtenerPartidos(COMPETICIONES[comp].codigo);
  if (id !== vistaActual) return;

  const jornadas = listaJornadas(partidos);
  if (!jornadas.length) {
    pintar(`${comp === "champions" ? pestanasChampions("partidos") : ""}
      <h1>${COMPETICIONES[comp].titulo}</h1>
      <p class="cargando">Todavía no hay partidos disponibles.</p>`);
    return;
  }

  const pendiente = partidos.find(p => p.status !== "FINISHED");
  const predeterminada = claveJornada(pendiente || partidos[partidos.length - 1]);
  const sel = jornadas.some(j => j.clave === clave) ? clave : predeterminada;
  const lista = partidos.filter(p => claveJornada(p) === sel);
  const etiquetaSel = comp === "champions" ? "Fase" : "Jornada";

  pintar(`${comp === "champions" ? pestanasChampions("partidos") : ""}
    <h1>${comp === "champions" ? "Champions League" : "Partidos"}</h1>
    <div class="selector">
      <label>${etiquetaSel}
        <select id="jornada">
          ${jornadas.map(j => `<option value="${esc(j.clave)}" ${j.clave === sel ? "selected" : ""}>${esc(j.etiqueta)}</option>`).join("")}
        </select>
      </label>
    </div>
    <div class="grid">${lista.map(tarjetaPartido).join("")}</div>`);

  document.getElementById("jornada").addEventListener("change", e => {
    location.hash = comp === "champions"
      ? `champions/${e.target.value}`
      : `partidos/${e.target.value}`;
  });
}

async function vistaChampions(id, sub) {
  if (sub === "clasificacion") return vistaClasificacion(id, "champions");
  return vistaPartidos(id, "champions", sub);
}

async function vistaPartido(id, param) {
  cargando();
  const encontrado = await buscarPartido(param);
  if (id !== vistaActual) return;
  if (!encontrado) throw new Error("Partido no encontrado");

  const { p, comp } = encontrado;
  const puedeOpinar = !["SCHEDULED", "TIMED", "POSTPONED"].includes(p.status);
  const op = obtenerOpinion(p.id);
  let nota = op ? op.nota : 0;
  const clave = claveJornada(p);

  pintar(`<a class="volver" href="#${rutaJornada(comp, clave)}">← ${etiquetaJornada(p)}</a>
    <div class="ficha">
      <div class="meta"><span>${COMPETICIONES[comp].titulo} · ${etiquetaJornada(p)}</span><span>${ESTADOS[p.status] || ""}</span></div>
      <div class="marcador-grande">
        <div class="lado">${escudo(p.homeTeam.crest)}<span>${esc(p.homeTeam.name)}</span></div>
        <span class="resultado">${marcador(p)}</span>
        <div class="lado">${escudo(p.awayTeam.crest)}<span>${esc(p.awayTeam.name)}</span></div>
      </div>
      <div class="meta-texto">${fechaTexto(p.utcDate)}</div>
    </div>
    ${puedeOpinar ? `
    <form class="op" id="form-op">
      <h2>Tu opinión</h2>
      <div class="estrellas" id="estrellas">
        ${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${n} estrellas">★</button>`).join("")}
      </div>
      <textarea id="texto" maxlength="1000" placeholder="¿Qué te ha parecido el partido?">${esc(op ? op.texto : "")}</textarea>
      <div class="acciones">
        <button class="btn" type="submit">Guardar opinión</button>
        ${op ? '<button class="btn sec" type="button" id="borrar">Borrar</button>' : ""}
      </div>
      <p class="msg" id="msg"></p>
    </form>` : `<p class="aviso-suave">Podrás opinar cuando se dispute el partido.</p>`}`);

  if (!puedeOpinar) return;

  const pintarEstrellas = () => {
    document.querySelectorAll("#estrellas button").forEach(b => {
      b.classList.toggle("on", Number(b.dataset.n) <= nota);
    });
  };
  pintarEstrellas();

  document.getElementById("estrellas").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    nota = Number(b.dataset.n);
    pintarEstrellas();
  });

  const msg = document.getElementById("msg");

  document.getElementById("form-op").addEventListener("submit", e => {
    e.preventDefault();
    if (!nota) {
      msg.textContent = "Elige una puntuación de 1 a 5 estrellas.";
      return;
    }
    guardarOpinion(p.id, {
      nota,
      texto: document.getElementById("texto").value.trim(),
      competicion: COMPETICIONES[comp].titulo,
      local: p.homeTeam.name,
      visitante: p.awayTeam.name,
      marcador: marcador(p),
      jornada: etiquetaJornada(p),
      fechaPartido: p.utcDate
    });
    msg.textContent = "Opinión guardada ✓";
  });

  const botonBorrar = document.getElementById("borrar");
  if (botonBorrar) {
    botonBorrar.addEventListener("click", () => {
      borrarOpinion(p.id);
      location.hash = "opiniones";
    });
  }
}

// Color de la fila según la posición: en LaLiga, Champions arriba y descenso abajo.
// En Champions (fase de liga): 1º-8º directos a octavos, 9º-24º play-off, 25º-36º eliminados.
function claseClasificacion(comp, pos) {
  if (comp === "champions") {
    if (pos <= 8) return "champions";
    if (pos >= 25) return "descenso";
    return "";
  }
  if (pos <= 4) return "champions";
  if (pos >= 18) return "descenso";
  return "";
}

function leyendaClasificacion(comp) {
  return comp === "champions"
    ? "Verde: directo a octavos · Play-off: 9º-24º · Rojo: eliminados"
    : "Verde: Champions League · Rojo: descenso";
}

async function vistaClasificacion(id, comp) {
  cargando();
  const grupos = await obtenerClasificacion(COMPETICIONES[comp].codigo);
  if (id !== vistaActual) return;

  const bloques = grupos.map(g => {
    const filas = g.tabla.map(r => {
      const clase = claseClasificacion(comp, r.position);
      const dg = r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference;
      return `<tr class="${clase}">
        <td>${r.position}</td>
        <td class="nombre"><span class="equipo">${escudo(r.team.crest)}<span>${esc(r.team.shortName || r.team.name)}</span></span></td>
        <td>${r.playedGames}</td>
        <td class="oculto-movil">${r.won}</td>
        <td class="oculto-movil">${r.draw}</td>
        <td class="oculto-movil">${r.lost}</td>
        <td class="oculto-movil">${r.goalsFor}</td>
        <td class="oculto-movil">${r.goalsAgainst}</td>
        <td>${dg}</td>
        <td class="pts">${r.points}</td>
      </tr>`;
    }).join("");

    return `${g.grupo ? `<h2>${esc(g.grupo)}</h2>` : ""}
    <div class="tabla-wrap"><table>
      <thead><tr>
        <th>#</th><th class="nombre">Equipo</th><th>PJ</th>
        <th class="oculto-movil">G</th><th class="oculto-movil">E</th><th class="oculto-movil">P</th>
        <th class="oculto-movil">GF</th><th class="oculto-movil">GC</th><th>DG</th><th>Pts</th>
      </tr></thead>
      <tbody>${filas}</tbody>
    </table></div>`;
  }).join("");

  pintar(`${comp === "champions" ? pestanasChampions("clasificacion") : ""}
    <h1>${comp === "champions" ? "Champions League" : "Clasificación"}</h1>
    ${bloques || '<p class="cargando">Sin clasificación disponible.</p>'}
    <p class="meta-texto">${leyendaClasificacion(comp)}</p>`);
}

async function vistaEquipos(id) {
  cargando();
  const equipos = await obtenerEquipos();
  if (id !== vistaActual) return;

  pintar(`<h1>Equipos</h1>
    <div class="grid">
      ${equipos.map(t => `<a class="tarjeta" href="#equipo/${t.id}">
        <div class="equipo">${escudo(t.crest)}<span>${esc(t.name)}</span></div>
        <div class="meta"><span>${esc(t.venue || "")}</span></div>
        <div class="meta"><span>Entrenador</span><span>${esc(t.coach && t.coach.name ? t.coach.name : "-")}</span></div>
      </a>`).join("")}
    </div>`);
}

async function vistaEquipo(id, param) {
  cargando();
  const equipos = await obtenerEquipos();
  if (id !== vistaActual) return;

  const t = equipos.find(e => String(e.id) === String(param));
  if (!t) throw new Error("Equipo no encontrado");

  const grupos = {};
  (t.squad || []).forEach(j => {
    const k = ORDEN_POS.includes(j.position) ? j.position : "Otros";
    (grupos[k] = grupos[k] || []).push(j);
  });

  const bloques = ORDEN_POS.filter(k => grupos[k]).map(k => `
    <h2>${ETIQUETA_POS[k] || "Otros"}</h2>
    <div class="grid">
      ${grupos[k].map(j => `<div class="tarjeta jugador">
        <strong>${esc(j.name)}</strong>
        <span class="meta-texto">${esc(j.nationality || "")}${j.dateOfBirth ? " · " + edad(j.dateOfBirth) + " años" : ""}</span>
      </div>`).join("")}
    </div>`).join("");

  pintar(`<a class="volver" href="#equipos">← Volver a equipos</a>
    <div class="cabecera-equipo">${escudo(t.crest)}<h1>${esc(t.name)}</h1></div>
    <p class="meta-texto">${esc(t.venue || "")} · Fundado en ${esc(t.founded || "-")} · Entrenador: ${esc(t.coach && t.coach.name ? t.coach.name : "-")}</p>
    ${bloques || '<p class="cargando">Sin plantilla disponible.</p>'}`);
}

function vistaOpiniones() {
  const lista = Object.entries(leerOpiniones())
    .sort((a, b) => new Date(b[1].actualizada) - new Date(a[1].actualizada));

  // Las opiniones antiguas guardan la jornada como número; las nuevas guardan la etiqueta
  const etiquetaGuardada = o => typeof o.jornada === "number" ? `Jornada ${o.jornada}` : (o.jornada || "");

  pintar(`<h1>Mis opiniones</h1>
    ${lista.length
      ? `<div class="grid">${lista.map(([pid, o]) => `<a class="tarjeta" href="#partido/${pid}">
          <div class="meta"><span>${esc(o.competicion || "LaLiga")} · ${esc(etiquetaGuardada(o))}</span><span>${fechaTexto(o.fechaPartido)}</span></div>
          <div class="equipo-linea"><strong>${esc(o.local)}</strong> ${esc(o.marcador)} <strong>${esc(o.visitante)}</strong></div>
          <div class="estrellas-vista">${"★".repeat(o.nota)}${"☆".repeat(5 - o.nota)}</div>
          ${o.texto ? `<p class="texto-op">${esc(o.texto)}</p>` : ""}
        </a>`).join("")}</div>`
      : '<p class="cargando">Todavía no has opinado de ningún partido. Entra en Partidos y elige uno.</p>'}`);
}

/* ---------- Rutas ---------- */

const RUTAS = {
  inicio: id => vistaInicio(id),
  partidos: (id, clave) => vistaPartidos(id, "liga", clave),
  clasificacion: id => vistaClasificacion(id, "liga"),
  champions: (id, sub) => vistaChampions(id, sub),
  partido: (id, param) => vistaPartido(id, param),
  equipos: id => vistaEquipos(id),
  equipo: (id, param) => vistaEquipo(id, param),
  opiniones: () => vistaOpiniones()
};

const MENU = {
  inicio: "inicio",
  partidos: "partidos",
  partido: "partidos",
  clasificacion: "clasificacion",
  champions: "champions",
  equipos: "equipos",
  equipo: "equipos",
  opiniones: "opiniones"
};

async function render() {
  const partes = (location.hash.slice(1) || "inicio").split("/");
  const ruta = partes[0] || "inicio";
  const param = partes[1];
  const id = ++vistaActual;

  document.querySelectorAll("[data-ruta]").forEach(a => {
    a.classList.toggle("activo", a.dataset.ruta === MENU[ruta]);
  });

  const vista = RUTAS[ruta] || RUTAS.inicio;
  try {
    await vista(id, param);
  } catch (e) {
    if (id === vistaActual) mostrarError(e);
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", render);
render();
