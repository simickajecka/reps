import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
http.createServer(async (req, res) => {
	const url = new URL(req.url, "http://x");
	const file = url.pathname === "/styles.css" ? path.join(here, "../..", "styles.css") : path.join(here, url.pathname === "/" ? "index.html" : url.pathname);
	try {
		const body = await readFile(file);
		res.writeHead(200, { "content-type": types[path.extname(file)] ?? "text/plain", "cache-control": "no-store" });
		res.end(body);
	} catch {
		res.writeHead(404).end("not found");
	}
}).listen(5178, () => console.log("preview on http://localhost:5178"));
