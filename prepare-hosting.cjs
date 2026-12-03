const { copyFileSync, mkdirSync } = require("node:fs");
const { join } = require("node:path");

const publicDirectory = join(__dirname, "public");
const appFiles = [
  "index.html",
  "style.css",
  "firebase-config.js",
  "auth.js",
  "app.js",
  "ai-service.js",
];

mkdirSync(publicDirectory, { recursive: true });
for (const file of appFiles) {
  copyFileSync(join(__dirname, file), join(publicDirectory, file));
}
console.log("Firebase Hosting files are ready in public/.");

if (process.argv.includes("--serve")) {
  const { createReadStream } = require("node:fs");
  const { createServer } = require("node:http");
  const { extname } = require("node:path");
  const contentTypes = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
  };

  createServer((request, response) => {
    const [path] = request.url.split("?");
    const file = path === "/" ? "index.html" : path.slice(1);
    if (!appFiles.includes(file)) {
      response.writeHead(404).end("File not found.");
      return;
    }
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(file)] + "; charset=utf-8",
    });
    createReadStream(join(publicDirectory, file)).pipe(response);
  }).listen(8080, "127.0.0.1", () => {
    console.log("Open http://127.0.0.1:8080 to use Expense Tracker.");
  });
}
