/* global __dirname, Buffer */
/**
 * A page for drawing what stands on a floor of the school: furniture, glass,
 * carpets. Run `yarn floor-editor` and open http://localhost:4177/?floor=4.
 *
 * It saves to `floor-<n>.json` beside this file, in metres and in map
 * coordinates. Nothing goes to the database or into the app from here: the
 * drawing is what the floor's 3D shapes are then written from.
 */
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const ts = require("typescript");

const ROOT = path.join(__dirname, "../..");
const PORT = Number(process.env.PORT) || 4177;
const MAX_BYTES = 5_000_000;

/** The app's own colours and outlines, so that the page never has a copy of them. */
function load(file) {
  const source = fs.readFileSync(path.join(ROOT, file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const module = { exports: {} };
  new Function("module", "exports", "require", outputText)(module, module.exports, () => ({}));
  return module.exports;
}

const drawingFile = (floor) => path.join(__dirname, `floor-${floor}.json`);

function floorData(floor) {
  const { rooms, features } = JSON.parse(fs.readFileSync(path.join(ROOT, "lib/mapSnapshot.json"), "utf8"));
  const file = drawingFile(floor);
  return {
    floor,
    outline: load("lib/floorOutlineCore.ts").floorOutline(floor),
    colours: load("constants/theme.ts").mapColors.light,
    rooms: rooms.filter((room) => room.floor === floor),
    features: features.filter((feature) => feature.floor === floor),
    drawing: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null,
  };
}

function save(floor, body) {
  const drawing = JSON.parse(body);
  if (!Array.isArray(drawing.objects)) throw new Error("Not a drawing");
  // Renamed into place, so that a crash cannot leave half a drawing.
  const file = drawingFile(floor);
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(drawing, null, 1)}\n`);
  fs.renameSync(`${file}.tmp`, file);
}

const server = http.createServer((request, response) => {
  const send = (status, type, body) => {
    response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
    response.end(body);
  };
  // Another website open in the browser must not be able to write here.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(request.headers.host)) {
    return send(403, "text/plain", "Only from this computer");
  }
  const url = new URL(request.url, `http://localhost:${PORT}`);
  if (request.method === "GET" && url.pathname === "/") {
    return send(200, "text/html; charset=utf-8", fs.readFileSync(path.join(__dirname, "index.html")));
  }
  const floor = Number(/^\/floor\/([0-4])$/.exec(url.pathname)?.[1] ?? NaN);
  if (Number.isNaN(floor)) return send(404, "text/plain", "Not found");
  if (request.method === "GET") {
    try {
      return send(200, "application/json", JSON.stringify(floorData(floor)));
    } catch (error) {
      return send(500, "text/plain", error.message);
    }
  }
  if (request.method !== "PUT" || request.headers["content-type"] !== "application/json") {
    return send(405, "text/plain", "Not allowed");
  }
  const chunks = [];
  let size = 0;
  request.on("data", (chunk) => {
    size += chunk.length;
    if (size > MAX_BYTES) request.destroy();
    else chunks.push(chunk);
  });
  request.on("end", () => {
    try {
      save(floor, Buffer.concat(chunks).toString("utf8"));
      send(200, "application/json", "{}");
    } catch (error) {
      send(400, "text/plain", error.message);
    }
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Floor editor: http://localhost:${PORT}/?floor=4`);
});
