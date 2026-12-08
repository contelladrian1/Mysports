// datos.js
// Capa de datos: pide a la API (vía functions/api) con caché, y guarda las opiniones en el navegador.

const CONFIG = {
  nombre: "LaLiga",
  apiBase: "/api",       // ruta de la función de Cloudflare Pages
  cacheMs: 5 * 60 * 1000 // 5 minutos de caché en el navegador
};

// Competiciones disponibles (código de football-data.org)
const COMPETICIONES = {
  liga: { codigo: "PD", titulo: "LaLiga" },
  champions: { codigo: "CL", titulo: "Champions League" }
};

const cacheAPI = new Map();

async function pedirAPI(ruta) {
  const guardado = cacheAPI.get(ruta);
  if (guardado && Date.now() - guardado.t < CONFIG.cacheMs) return guardado.datos;

  const res = await fetch(`${CONFIG.apiBase}/${ruta}`);
  if (!res.ok) {
    let mensaje = `Error ${res.status} al consultar los datos`;
    try {
      const cuerpo = await res.json();
      mensaje = cuerpo.message || cuerpo.error || mensaje;
    } catch (_) { /* respuesta sin JSON */ }
    throw new Error(mensaje);
  }

  const datos = await res.json();
  cacheAPI.set(ruta, { t: Date.now(), datos });
  return datos;
}

/* ---------- Champions League (API-Ninjas) ----------
   La respuesta de API-Ninjas se convierte al mismo formato que usa la web para LaLiga. */

const ESTADO_CHAMPIONS = {
  scheduled: "SCHEDULED",
  delayed: "TIMED",
  in_progress: "IN_PLAY",
  final: "FINISHED",
  postponed: "POSTPONED",
  canceled: "CANCELLED",
  suspended: "SUSPENDED"
};

function partidoDesdeChampions(m) {
  const estado = ESTADO_CHAMPIONS[m.status] || "SCHEDULED";
  const hora = m.start_time || "00:00";
  const fecha = m.start_time && m.start_time.includes("T") ? m.start_time : `${m.date}T${hora}:00Z`;
  const equipo = t => ({ name: t.name, shortName: t.abbreviation || t.name, crest: "" });
  return {
    id: `ucl-${m.game_id}`,
    utcDate: fecha,
    status: estado,
    matchday: typeof m.round === "number" ? m.round : null,
    stage: m.season_type === "league_phase" ? "LEAGUE_STAGE" : String(m.round || m.season_type || "otra"),
    // El plan gratuito solo muestra el marcador cuando el partido ha terminado
    score: estado === "FINISHED" ? { fullTime: { home: m.home_score, away: m.away_score } } : null,
    homeTeam: equipo(m.home_team),
    awayTeam: equipo(m.away_team)
  };
}

function tablaDesdeChampions(filas) {
  return filas
    .map(f => ({
      position: f.league_rank,
      team: { name: f.team.name, shortName: f.team.abbreviation || f.team.name, crest: "" },
      playedGames: f.games_played,
      won: f.wins,
      draw: f.draws,
      lost: f.losses,
      goalsFor: f.goals_for,
      goalsAgainst: f.goals_against,
      goalDifference: f.goal_difference,
      points: f.points
    }))
    .sort((a, b) => a.position - b.position);
}

// Devuelve una lista de tablas. LaLiga tiene una sola; Champions puede tener una por grupo.
async function obtenerClasificacion(codigo = "PD") {
  if (codigo === "CL") {
    const filas = await pedirAPI("competitions/CL/standings");
    return [{ grupo: "", tabla: tablaDesdeChampions(filas) }];
  }
  const d = await pedirAPI(`competitions/${codigo}/standings`);
  const totales = d.standings.filter(s => s.type === "TOTAL");
  const origen = totales.length ? totales : d.standings.slice(0, 1);
  return origen.map(s => ({
    grupo: s.group ? s.group.replace("GROUP_", "Grupo ") : "",
    tabla: s.table
  }));
}

async function obtenerPartidos(codigo = "PD") {
  if (codigo === "CL") {
    const lista = await pedirAPI("competitions/CL/matches");
    return lista.map(partidoDesdeChampions)
      .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
  }
  const d = await pedirAPI(`competitions/${codigo}/matches`);
  return d.matches.slice().sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
}

async function obtenerEquipos() {
  const d = await pedirAPI(`competitions/PD/teams`);
  return d.teams.slice().sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/* ---------- Opiniones (guardadas en este navegador) ---------- */

const CLAVE_OPINIONES = "mysports_laliga_opiniones_v1";

function leerOpiniones() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_OPINIONES)) || {};
  } catch (_) {
    return {};
  }
}

function obtenerOpinion(partidoId) {
  return leerOpiniones()[partidoId] || null;
}

function guardarOpinion(partidoId, datos) {
  const todas = leerOpiniones();
  todas[partidoId] = { ...datos, actualizada: new Date().toISOString() };
  localStorage.setItem(CLAVE_OPINIONES, JSON.stringify(todas));
}

function borrarOpinion(partidoId) {
  const todas = leerOpiniones();
  delete todas[partidoId];
  localStorage.setItem(CLAVE_OPINIONES, JSON.stringify(todas));
}
