import { defineConfig } from "vite";
import { prices } from "./api.mjs";
const api = (server: any) => {
  server.middlewares.use("/api/prices", async (req: any, res: any) => {
    const response = await prices(new Request("https://localhost/" + req.url));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
};
export default defineConfig({
  server: { allowedHosts: [".preview.chatgpt.site"] },
  plugins: [
    { name: "catalog", configureServer: api, configurePreviewServer: api },
  ],
});
