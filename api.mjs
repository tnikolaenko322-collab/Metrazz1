export async function prices(request) {
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q || q.length > 80 || request.method !== "GET")
    return new Response(null, { status: 400 });
  const source = new URL(
    "https://catalog.onliner.by/sdapi/catalog.api/search/products",
  );
  source.searchParams.set("query", q);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 5500);
  try {
    const result = await fetch(source, {
      signal: abort.signal,
      headers: { accept: "application/json" },
      redirect: "error",
    });
    if (!result.ok) throw Error();
    const { products } = await result.json();
    const offers = [];
    for (const product of products.slice(0, 30)) {
      const price = product.prices?.price_min;
      if (
        price?.currency !== "BYN" ||
        !(Number(price.amount) > 0) ||
        !Number.isFinite(Number(price.amount))
      )
        continue;
      const url = product.html_url;
      if (
        !url?.startsWith("https://catalog.onliner.by/") ||
        offers.some((o) => o.url === url) ||
        !product.schema?.key ||
        !product.extended_name
      )
        continue;
      offers.push({
        url,
        price: Number(price.amount),
        schema: product.schema.key,
        category: product.schema.name,
        name: product.extended_name,
      });
    }
    return Response.json(
      {
        offers,
        date: new Date(Date.now() + 10800000).toISOString().slice(0, 10),
      },
      { headers: { "cache-control": "private,max-age=900" } },
    );
  } catch {
    return Response.json({ error: "catalog_unavailable" }, { status: 503 });
  } finally {
    clearTimeout(timer);
  }
}
