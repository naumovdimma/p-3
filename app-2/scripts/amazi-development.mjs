import http from "node:http";

const port = Number(process.env.PORT);
const phpPort = Number(process.env.PHP_PORT || 8001);

if (!Number.isInteger(port) || port < 1) {
  throw new Error("PORT must be configured");
}

const server = http.createServer((request, response) => {
  const upstream = http.request(
    {
      hostname: "127.0.0.1",
      port: phpPort,
      method: request.method,
      path: request.url,
      headers: request.headers,
    },
    (upstreamResponse) => {
      response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
      upstreamResponse.pipe(response);
    },
  );

  upstream.on("error", () => {
    if (!response.headersSent) {
      response.writeHead(502, { "content-type": "application/json; charset=utf-8" });
    }
    response.end(JSON.stringify({ error: "PHP backend is not running" }));
  });

  request.pipe(upstream);
});

server.listen(port, "0.0.0.0");
