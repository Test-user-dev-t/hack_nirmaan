import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import express, { Router } from "express";

/*
 * Live API documentation (Swagger UI) for a deployed sandbox. Off unless ENABLE_API_DOCS=true.
 *
 * - `/api/openapi.json` is the route list generated from the code (see scripts/openapi.ts).
 * - `/api/docs/` is Swagger UI, served from our own files: nothing is loaded from another website,
 *   because this page shares the API's address and therefore its cookies.
 * - These two paths are public so the page can open before anyone signs in. They list routes only.
 *   Every route they describe still checks the session, role and project access as usual, and
 *   "Try it out" works after signing in with POST /api/auth/sign-in/email.
 */

const SPEC_CANDIDATES = ["dist/openapi.json", "../../docs/openapi/openapi.json"];

/** The generated spec: next to the built server in an image, or in docs/ when running from source. */
export function loadOpenApiSpec(cwd: string = process.cwd()): string | null {
  for (const candidate of SPEC_CANDIDATES) {
    const file = resolve(cwd, candidate);
    if (existsSync(file)) return readFileSync(file, "utf8");
  }
  return null;
}

/** Tells Swagger UI where the spec is. Replaces the file that ships with the package (which points at a demo spec). */
const INITIALIZER = `window.onload = function () {
  window.ui = SwaggerUIBundle({
    url: "/api/openapi.json",
    dom_id: "#swagger-ui",
    deepLinking: true,
    persistAuthorization: false,
    tryItOutEnabled: false,
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    layout: "StandaloneLayout",
  });
};
`;

export function docsRouter(): Router {
  const router = Router();
  const uiDir = dirname(createRequire(import.meta.url).resolve("swagger-ui-dist/package.json"));

  router.get("/api/openapi.json", (_req, res) => {
    const spec = loadOpenApiSpec();
    if (!spec) {
      res.status(404).json({ error: { code: "not_found", message: "The API description has not been generated." } });
      return;
    }
    res.type("application/json").send(spec);
  });

  // Swagger UI loads its files by relative address, so the page must be opened with a trailing slash.
  router.get("/api/docs", (req, res, next) => {
    if (req.originalUrl.split("?")[0]!.endsWith("/")) return next();
    res.redirect(301, "/api/docs/");
  });
  router.get("/api/docs/swagger-initializer.js", (_req, res) => res.type("application/javascript").send(INITIALIZER));
  router.use("/api/docs", express.static(uiDir, { index: "index.html", dotfiles: "ignore", fallthrough: true }));
  return router;
}
