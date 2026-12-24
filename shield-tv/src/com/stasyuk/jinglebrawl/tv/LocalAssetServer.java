package com.stasyuk.jinglebrawl.tv;

import android.content.res.AssetManager;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Tiny loopback-only HTTP server (127.0.0.1:<ephemeral>) serving bundled assets/web/
 * so root-relative URLs (/img/..., /app.js, /solo), ES modules, DecompressionStream,
 * Web Audio, and Canvas run identically offline on NVIDIA Shield TV with zero CORS issues.
 */
public final class LocalAssetServer {
    private final AssetManager assets;
    private ServerSocket serverSocket;
    private ExecutorService pool;
    private volatile boolean running;
    private int port;

    public LocalAssetServer(AssetManager assets) {
        this.assets = assets;
    }

    public int start() throws IOException {
        serverSocket = new ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"));
        port = serverSocket.getLocalPort();
        running = true;
        pool = Executors.newFixedThreadPool(8);
        Thread acceptThread = new Thread(this::acceptLoop, "JingleBrawl-HttpAccept");
        acceptThread.setDaemon(true);
        acceptThread.start();
        return port;
    }

    public int getPort() {
        return port;
    }

    public void stop() {
        running = false;
        if (serverSocket != null) {
            try { serverSocket.close(); } catch (IOException ignored) {}
        }
        if (pool != null) {
            pool.shutdownNow();
        }
    }

    private void acceptLoop() {
        while (running) {
            try {
                final Socket client = serverSocket.accept();
                pool.execute(() -> handleClient(client));
            } catch (IOException e) {
                if (!running) break;
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(5000);
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(s.getInputStream(), StandardCharsets.US_ASCII));
            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;

            // Drain request headers
            String header;
            while ((header = reader.readLine()) != null && !header.isEmpty()) {
                // ignore
            }

            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                sendSimple(s.getOutputStream(), 400, "Bad Request", "Bad Request");
                return;
            }
            String method = parts[0].toUpperCase(Locale.US);
            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                sendSimple(s.getOutputStream(), 405, "Method Not Allowed", "Method Not Allowed");
                return;
            }

            String rawTarget = parts[1];
            int qIdx = rawTarget.indexOf('?');
            String rawPath = qIdx >= 0 ? rawTarget.substring(0, qIdx) : rawTarget;
            String decodedPath = URLDecoder.decode(rawPath, "UTF-8");

            // Prevent path traversal
            if (decodedPath.contains("..") || decodedPath.contains("\\")) {
                sendSimple(s.getOutputStream(), 403, "Forbidden", "Forbidden");
                return;
            }

            // SPA routes map cleanly to index.html
            String assetRel;
            if ("/".equals(decodedPath) || "/index.html".equals(decodedPath)
                    || "/solo".equals(decodedPath) || "/solo/".equals(decodedPath)
                    || "/demo".equals(decodedPath) || "/demo/".equals(decodedPath)
                    || "/tournament".equals(decodedPath) || "/tournament/".equals(decodedPath)
                    || "/join".equals(decodedPath) || decodedPath.startsWith("/join/")
                    || "/host".equals(decodedPath) || decodedPath.startsWith("/host/")) {
                assetRel = "web/index.html";
            } else {
                String clean = decodedPath.startsWith("/") ? decodedPath.substring(1) : decodedPath;
                assetRel = "web/" + clean;
            }

            byte[] data = readAsset(assetRel);
            if (data == null) {
                sendSimple(s.getOutputStream(), 404, "Not Found", "Not Found");
                return;
            }

            String mime = mimeType(assetRel);
            boolean cacheable = assetRel.startsWith("web/img/") || assetRel.startsWith("web/fonts/");
            OutputStream out = s.getOutputStream();
            StringBuilder headers = new StringBuilder();
            headers.append("HTTP/1.1 200 OK\r\n");
            headers.append("Content-Type: ").append(mime).append("\r\n");
            headers.append("Content-Length: ").append(data.length).append("\r\n");
            headers.append("Cache-Control: ").append(cacheable ? "public, max-age=3600" : "no-cache").append("\r\n");
            headers.append("Connection: close\r\n\r\n");
            out.write(headers.toString().getBytes(StandardCharsets.US_ASCII));
            if (!"HEAD".equals(method)) {
                out.write(data);
            }
            out.flush();
        } catch (IOException ignored) {
            // Client closed connection early
        }
    }

    private byte[] readAsset(String assetPath) {
        try (InputStream in = assets.open(assetPath);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private void sendSimple(OutputStream out, int code, String status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        String resp = "HTTP/1.1 " + code + " " + status + "\r\n"
                + "Content-Type: text/plain; charset=utf-8\r\n"
                + "Content-Length: " + bytes.length + "\r\n"
                + "Connection: close\r\n\r\n";
        out.write(resp.getBytes(StandardCharsets.US_ASCII));
        out.write(bytes);
        out.flush();
    }

    private static String mimeType(String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".json")) return "application/json; charset=utf-8";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".ogg")) return "audio/ogg";
        if (lower.endsWith(".m4a")) return "audio/mp4";
        if (lower.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }
}
