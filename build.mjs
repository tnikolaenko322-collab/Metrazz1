import { zipSync } from "fflate";
import { readdirSync } from "node:fs";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
} from "node:fs";
const text = (p) => read(p, "utf8");
const asset = (url, type) =>
  "data:" + type + ";base64," + read("dist" + url).toString("base64");
const html = text("dist/index.html").replace(
  /<script>\s*if \(location\.hostname[\s\S]*?<\/script>/,
  "",
);
const style = text("dist" + html.match(/href="([^"]+\.css)"/)[1]).replace(
  /url\((\/assets\/[^)]+\.woff2)\)/g,
  (_, p) => "url(" + asset(p, "font/woff2") + ")",
);
const js = text("dist" + html.match(/src="([^"]+\.js)"/)[1]).replace(
  /<\/script/gi,
  "<\\/script",
);
const licenses = [
  "@fontsource-variable/manrope",
  "@fontsource-variable/golos-text",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
]
  .map((p) => p + "\n" + text("node_modules/" + p + "/LICENSE"))
  .join("\n")
  .replaceAll("--", "- -");
const page =
  html
    .replace(/<script [^>]+><\/script>/, "")
    .replace(/<link rel="stylesheet".*?>/, () => "<style>" + style + "</style>")
    .replace("/mark.svg", asset("/mark.svg", "image/svg+xml"))
    .replace(
      "</body>",
      () => '<script type="module">' + js + "</script></body>",
    ) +
  "<!--" +
  licenses +
  "-->";
write("dist/metrazh.html", page);
mkdirSync("dist/server", { recursive: true });
const source = [
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "vite.config.ts",
  "index.html",
  "api.mjs",
  "tests.mjs",
  "build.mjs",
  "public/mark.svg",
  ...readdirSync("src").map((f) => "src/" + f),
];
const archive = zipSync({
  "metrazh.html": read("dist/metrazh.html"),
  "README.md": read("README.md"),
  ...Object.fromEntries(source.map((p) => ["source/" + p, read(p)])),
});
write("dist/metrazh.zip", archive);
if (process.argv.includes("--pages")) {
  mkdirSync("docs", { recursive: true });
  write("docs/index.html", page);
  write("docs/metrazh.html", page);
  write("docs/metrazh.zip", archive);
}
const worker =
  text("api.mjs").replace(
    "export async function prices",
    "async function prices",
  ) +
  "\nconst html=" +
  JSON.stringify(page) +
  ";\n" +
  `
export default {
 async fetch(request){
  const path=new URL(request.url).pathname
  if(path==='/api/prices')return prices(request)
  if(path==='/metrazh.zip')return new Response(Uint8Array.from(atob("${Buffer.from(archive).toString("base64")}"),ch=>ch.charCodeAt(0)),{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="metrazh.zip"'}})
  if(path==='/mark.svg')return new Response(${JSON.stringify(text("public/mark.svg"))},{headers:{'Content-Type':'image/svg+xml'}})
  if(!['/','/index.html','/metrazh.html'].includes(path))return new Response('Страница не найдена',{status:404})
  const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}
  if(path==='/metrazh.html')headers['Content-Disposition']='attachment; filename="metrazh.html"'
  return new Response(html,{headers})
 }
}
`;
write("dist/server/index.js", worker);
