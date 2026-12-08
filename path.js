// functions/api/[[path]].js
// Función de Cloudflare Pages: actúa de puente seguro entre la web y la API de datos de fútbol.
// La clave (FOOTBALL_API_KEY) se guarda en Cloudflare y nunca llega al navegador.

const RUTAS_PERMITIDAS = /^competitions\/PD\/(matches|standings|teams)$/;

function respuestaJSON(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extra },
  });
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
