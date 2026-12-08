// functions/api/[[path]].js
// Función de Cloudflare Pages: actúa de puente seguro entre la web y la API de datos de fútbol.
// La clave (FOOTBALL_API_KEY) se guarda en Cloudflare y nunca llega al navegador.
// PD = LaLiga, CL = UEFA Champions League (códigos de football-data.org).

const RUTAS_PERMITIDAS = /^competitions\/(PD|CL)\/(matches|standings|teams)$/;

function respuestaJSON(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extra },
  });
}

// Champions League: se pide a API-Ninjas (https://api-ninjas.com/api/champions-league).
// Su clave va en la cabecera X-Api-Key y se guarda en Cloudflare como API_NINJAS_KEY.
const TEMPORADA_CL = 2026; // 2026 = temporada 2026-27
const RESULTADOS_POR_PAGINA = 50; // el plan gratuito devuelve 50 resultados por página

async function pedirChampions(env, ruta) {
  if (!env.API_NINJAS_KEY) {
    return respuestaJSON({ error: "Falta la variable API_NINJAS_KEY en Cloudflare Pages" }, 500);
  }

  const opciones = {
    headers: { "X-Api-Key": env.API_NINJAS_KEY },
    cf: { cacheTtl: 300, cacheEverything: true },
  };

  if (ruta === "matches") {
    // El plan gratuito no admite "limit": la API devuelve sus resultados por defecto.
    // Se piden páginas siguientes con "offset"; si la API lo rechaza, nos quedamos con lo ya recibido.
    let todos = [];
    for (let offset = 0; offset < 1000; offset += RESULTADOS_POR_PAGINA) {
      const url = `https://api.api-ninjas.com/v1/soccermatches?league=ucl&season=${TEMPORADA_CL}` +
        (offset > 0 ? `&offset=${offset}` : "");
      let res;
      try {
        res = await fetch(url, opciones);
      } catch (e) {
        if (offset === 0) return respuestaJSON({ error: "No se pudo conectar con la API de la Champions" }, 502);
        break;
      }
      if (!res.ok) {
        if (offset === 0) {
          const detalle = await res.text();
          return respuestaJSON({ error: `Error ${res.status} en la API de la Champions: ${detalle.slice(0, 300)}` }, res.status);
        }
        break; // páginas siguientes no disponibles en este plan
      }
      const pagina = await res.json();
      if (!Array.isArray(pagina) || pagina.length === 0) break;
      todos = todos.concat(pagina);
      if (pagina.length < RESULTADOS_POR_PAGINA) break;
    }
    return respuestaJSON(todos, 200, { "Cache-Control": "public, max-age=300" });
  }

  if (ruta === "standings") {
    const url = `https://api.api-ninjas.com/v1/soccerstandings?league=ucl&season=${TEMPORADA_CL}`;
    let res;
    try {
      res = await fetch(url, opciones);
    } catch (e) {
      return respuestaJSON({ error: "No se pudo conectar con la API de la Champions" }, 502);
    }
    if (!res.ok) {
      const detalle = await res.text();
      return respuestaJSON({ error: `Error ${res.status} en la API de la Champions: ${detalle.slice(0, 300)}` }, res.status);
    }
    return respuestaJSON(await res.json(), 200, { "Cache-Control": "public, max-age=300" });
  }

  return respuestaJSON({ error: "Ruta no permitida" }, 404);
}

export async function onRequest(context) {
  const { request, env, params } = context;

  if (request.method !== "GET") {
    return respuestaJSON({ error: "Método no permitido" }, 405);
  }

  const ruta = Array.isArray(params.path) ? params.path.join("/") : String(params.path || "");
  if (!RUTAS_PERMITIDAS.test(ruta)) {
    return respuestaJSON({ error: "Ruta no permitida" }, 404);
  }

  // competitions/CL/... va a API-Ninjas; competitions/PD/... sigue en football-data.org
  const [, competicion, recurso] = ruta.split("/");
  if (competicion === "CL") {
    return pedirChampions(env, recurso);
  }

  if (!env.FOOTBALL_API_KEY) {
    return respuestaJSON({ error: "Falta la variable FOOTBALL_API_KEY en Cloudflare Pages" }, 500);
  }

  const url = new URL(request.url);
  const destino = `https://api.football-data.org/v4/${ruta}${url.search}`;

  let res;
  try {
    res = await fetch(destino, {
      headers: { "X-Auth-Token": env.FOOTBALL_API_KEY },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
  } catch (e) {
    return respuestaJSON({ error: "No se pudo conectar con la API de datos" }, 502);
  }

  const cuerpo = await res.text();
  return new Response(cuerpo, {
    status: res.status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
