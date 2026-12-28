import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";

// Puts the script and styles inside index.html, so the page also works when
// opened straight from disk, where browsers refuse to load module files.
const singleFile = {
  name: "single-file",
  enforce: "post",
  generateBundle(_, bundle) {
    const html = bundle["index.html"];
    for (const [name, file] of Object.entries(bundle)) {
      if (name.endsWith(".js")) {
        const code = file.code.replace(/<\/script/gi, "<\\/script");
        html.source = html.source.replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/, () => `<script type="module">${code}</script>`);
      } else if (name.endsWith(".css")) {
        html.source = html.source.replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => `<style>${file.source}</style>`);
      } else continue;
      delete bundle[name];
    }
  },
};

// "npm run phone" serves over https on the local network, since phones only offer
// their save sheet there. The certificate is home-made, so the browser warns once.
export default defineConfig(({ mode }) => ({
  root: "app",
  base: "./",
  build: { outDir: "../dist", emptyOutDir: true },
  plugins: [react(), singleFile, mode === "phone" && basicSsl()],
}));
