import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const allowedOrigins = new Set([
  "https://junior-pobee.github.io",
  "http://localhost:5173"
]);

const categoryMap: Record<string, string | null> = {
  latest: null,
  technology: "science_technology",
  business: "economy_business_finance",
  general: "general"
};

const cache = new Map<string, { expires: number; news: unknown[] }>();

function jsonResponse(body: unknown, status: number, origin: string | null) {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "private, max-age=300",
    "Vary": "Origin"
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, x-client-info, apikey, content-type");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function toRfc3339(value: Date) {
  return value.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function safeUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

async function requestNews(url: URL, apiKey: string) {
  const response = await fetch(url, {
    headers: {
      Authorization: "Bearer " + apiKey,
      "User-Agent": "LumenPlay/1.0",
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = response.status === 429 ? "Currents daily request limit reached. Please try again later." : "Currents could not return news right now.";
    throw new Error(message);
  }
  if (payload.status !== "ok" || !Array.isArray(payload.news)) {
    throw new Error("Currents returned an unexpected news response.");
  }
  return payload.news;
}

Deno.serve(async req => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return jsonResponse({ ok: true }, 200, origin);
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "Origin not allowed." }, 403, origin);

  const apiKey = Deno.env.get("CURRENTS_API_KEY");
  if (!apiKey) return jsonResponse({ error: "The news provider key has not been configured yet." }, 503, origin);

  let input: { category?: string; days?: number; refresh?: boolean; search?: string };
  try {
    input = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400, origin);
  }

  const category = typeof input.category === "string" ? input.category : "latest";
  const days = input.days === 7 ? 7 : 30;
  const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
  if (!(category in categoryMap)) return jsonResponse({ error: "Unsupported news category." }, 400, origin);
  if (search.length > 0 && search.length < 2) return jsonResponse({ error: "Enter at least two characters to search." }, 400, origin);

  const cacheKey = category + ":" + days + ":" + search.toLowerCase();
  const cached = cache.get(cacheKey);
  if (!input.refresh && cached && cached.expires > Date.now()) {
    return jsonResponse({ news: cached.news, cached: true }, 200, origin);
  }

  try {
    const now = new Date();
    const oldest = new Date(now.getTime() - days * 86400000);
    let rawNews: any[] = [];

    if (category === "latest" && !search) {
      const url = new URL("https://api.currentsapi.services/v2/latest-news");
      url.searchParams.set("language", "en");
      url.searchParams.set("page_size", "20");
      rawNews = await requestNews(url, apiKey);
    } else {
      const categoryValue = categoryMap[category];
      const windows: Array<{ start: Date; end: Date }> = [];
      let end = now;
      while (end > oldest) {
        const start = new Date(Math.max(oldest.getTime(), end.getTime() - 7 * 86400000));
        windows.push({ start, end });
        end = start;
      }
      const responses = await Promise.all(windows.map(({ start, end }) => {
        const url = new URL("https://api.currentsapi.services/v2/search");
        url.searchParams.set("language", "en");
        if (search) url.searchParams.set("keywords", search);
        if (categoryValue) url.searchParams.set("category", categoryValue);
        url.searchParams.set("start_date", toRfc3339(start));
        url.searchParams.set("end_date", toRfc3339(end));
        url.searchParams.set("page_size", "20");
        return requestNews(url, apiKey);
      }));
      rawNews = responses.flat();
    }

    const unique = new Map<string, any>();
    for (const item of rawNews) {
      const published = new Date(item.published);
      if (!Number.isFinite(published.getTime()) || published < oldest || published > now) continue;
      const url = safeUrl(item.url);
      if (!url || typeof item.title !== "string" || !item.title.trim()) continue;
      const id = typeof item.id === "string" && item.id ? item.id : url;
      if (!unique.has(id)) {
        let source = "";
        try {
          source = new URL(url).hostname.replace(/^www\./, "");
        } catch {
          source = "";
        }
        unique.set(id, {
          id,
          title: item.title,
          description: typeof item.description === "string" ? item.description : "",
          url,
          image: safeUrl(item.image),
          author: typeof item.author === "string" ? item.author : null,
          source,
          category: Array.isArray(item.category) ? item.category : [],
          published: published.toISOString()
        });
      }
    }

    const news = Array.from(unique.values()).sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
    cache.set(cacheKey, { expires: Date.now() + 5 * 60 * 1000, news });
    return jsonResponse({ news, cached: false }, 200, origin);
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "News could not be loaded." }, 502, origin);
  }
});
