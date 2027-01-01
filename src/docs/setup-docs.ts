import { INestApplication } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { AccountingModule } from "@src/accounting/accounting.module";
import { AppVersionModule } from "@src/app-version/app-version.module";
import { DiscoveryModule } from "@src/discovery/discovery.module";
import { PotModule } from "@src/pot/pot.module";
import { UserModule } from "@src/user/user.module";
import { createAsyncApiDocument } from "@src/docs/asyncapi";
import { createOpenApiDocument } from "@src/docs/openapi";

const VIEWER = "https://unpkg.com/@asyncapi/react-component@3.3.6";

// SRI hashes: the page shares an origin with the admin panel.
const WS_PAGE = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PotG WebSocket API</title>
<link rel="stylesheet" href="${VIEWER}/styles/default.min.css" integrity="sha384-9TE9CLnNvFU6y0ZZyE/+iHJQHgV8f4ZugzgJinET7C5zSBEb91L0BQvZTjagKKHT" crossorigin="anonymous">
</head>
<body>
<div id="asyncapi"></div>
<script src="${VIEWER}/browser/standalone/index.js" integrity="sha384-KEWTueg80cAURGRcT8LvlJpwoLwTyZ4vVJCHlehfXzX2pSY/eE4JqHT3Opiwkush" crossorigin="anonymous"></script>
<script>
AsyncApiStandalone.render(
  { schema: { url: "/docs/asyncapi.json", requestOptions: { credentials: "same-origin" } }, config: { show: { sidebar: true } } },
  document.getElementById("asyncapi"),
);
</script>
</body>
</html>`;

const SCALAR = "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0";

const SCALAR_PAGE = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PotG API</title>
</head>
<body>
<div id="app"></div>
<script src="${SCALAR}/dist/browser/standalone.js" integrity="sha384-xe2T/vWpnA8/GyHv6E94/qAF/Ajwj9UzVI2Q5fRon0voFzu5RRIIc+3+XDsFp5zB" crossorigin="anonymous"></script>
<script>
Scalar.createApiReference("#app", {
  url: "/docs/openapi.json",
  telemetry: false,
  withDefaultFonts: false,
  agent: { disabled: true },
  mcp: { disabled: true },
});
</script>
</body>
</html>`;

const basicAuth =
  (password: string) => (req: Request, res: Response, next: NextFunction) => {
    const [, encoded = ""] = (req.headers.authorization ?? "").split(" ");
    const decoded = Buffer.from(encoded, "base64").toString();
    const given = Buffer.from(decoded.slice(decoded.indexOf(":") + 1));
    const expected = Buffer.from(password);
    if (given.length === expected.length && timingSafeEqual(given, expected)) {
      return next();
    }
    res.set("WWW-Authenticate", 'Basic realm="PotG docs"').sendStatus(401);
  };

/** /docs (REST) 와 /docs/ws (WebSocket). DOCS_PASSWORD 가 없으면 열지 않습니다. */
export function setupDocs(app: INestApplication) {
  const password = process.env.DOCS_PASSWORD;
  if (!password) return;

  app.use("/docs", basicAuth(password));

  const openapi = createOpenApiDocument(app, [
    UserModule,
    PotModule,
    AccountingModule,
    DiscoveryModule,
    AppVersionModule,
  ]);
  const asyncapi = createAsyncApiDocument(openapi);

  const http = app.getHttpAdapter();
  http.get("/docs", (_: Request, res: Response) =>
    res.type("html").send(SCALAR_PAGE),
  );
  http.get("/docs/openapi.json", (_: Request, res: Response) =>
    res.json(openapi),
  );
  http.get("/docs/ws", (_: Request, res: Response) =>
    res.type("html").send(WS_PAGE),
  );
  http.get("/docs/asyncapi.json", (_: Request, res: Response) =>
    res.json(asyncapi),
  );
}
