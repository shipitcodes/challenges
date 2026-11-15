// Ayudante del enjambre de pruebas de Shipcode: un tracker HTTP y pares TCP
// que siguen un guion de bytes. Lo invoca harness/swarm.sh; no lo modifiques,
// las pruebas dependen de su comportamiento exacto.
//
// No conoce BitTorrent: solo compara los bytes que recibe con los del guion y
// envía los bytes que el guion indica. El formato del guion está en el README.

import java.io.ByteArrayOutputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

public final class Swarm {
    private static final int EXPECT_TIMEOUT_MS = 10_000;
    private static final int WAIT_TIMEOUT_MS = 10_000;
    private static final int STOP_GRACE_MS = 2_000;
    private static final int MAX_HEADER = 64 * 1024;
    private static final int SHOWN_EXTRA = 32;
    private static final Pattern NAME = Pattern.compile("^[a-z0-9][a-z0-9-]*$");

    private Swarm() {}

    private static void fail(String message) {
        System.err.println("error: swarm: " + message);
        System.err.flush();
        Runtime.getRuntime().halt(2);
    }

    // ------------------------------------------------------------ guion

    /** Fragmento de bytes: literal o el puerto de una escucha. */
    private record Part(byte[] literal, String portOf) {}

    private static final class Step {
        final int line;
        final String kind;
        List<Part> parts;
        byte[] data = new byte[0];
        int[] groups = new int[0];
        String path = "";
        long offset;
        long length;
        long ms;
        String event = "";

        Step(int line, String kind) {
            this.line = line;
            this.kind = kind;
        }
    }

    private static final class Reply {
        final int line;
        final int status;
        final List<Part> parts;
        byte[] body = new byte[0];

        Reply(int line, int status, List<Part> parts) {
            this.line = line;
            this.status = status;
            this.parts = parts;
        }
    }

    private static final class Listener {
        final String kind;
        final String name;
        final List<Reply> replies = new ArrayList<>();
        final List<List<Step>> scripts = new ArrayList<>();
        ServerSocket server;
        int port;
        final List<List<String>> requests = new ArrayList<>();
        final List<String> statuses = new ArrayList<>();
        int accepted;
        final List<String> extra = new ArrayList<>();
        final List<Socket> conns = new ArrayList<>();

        Listener(String kind, String name) {
            this.kind = kind;
            this.name = name;
            if (kind.equals("tcp")) {
                scripts.add(new ArrayList<>());
            }
        }
    }

    private static final List<Listener> LISTENERS = new ArrayList<>();
    private static final Map<String, Listener> BY_NAME = new HashMap<>();
    private static final Map<String, CountDownLatch> MARKS = new HashMap<>();
    private static final List<Thread> THREADS = new ArrayList<>();
    private static volatile boolean stopping;

    private static List<String> tokenize(String text, int line) {
        List<String> tokens = new ArrayList<>();
        int i = 0;
        while (i < text.length()) {
            char c = text.charAt(i);
            if (c == ' ' || c == '\t' || c == '\r') {
                i++;
                continue;
            }
            if (c == '#') {
                break;
            }
            if (c == '"') {
                int end = text.indexOf('"', i + 1);
                if (end < 0) {
                    fail("línea " + line + ": falta cerrar las comillas");
                }
                tokens.add(text.substring(i, end + 1));
                i = end + 1;
                continue;
            }
            int start = i;
            while (i < text.length() && " \t\r".indexOf(text.charAt(i)) < 0) {
                i++;
            }
            tokens.add(text.substring(start, i));
        }
        return tokens;
    }

    private static int hexDigit(char c) {
        if (c >= '0' && c <= '9') {
            return c - '0';
        }
        if (c >= 'a' && c <= 'f') {
            return c - 'a' + 10;
        }
        if (c >= 'A' && c <= 'F') {
            return c - 'A' + 10;
        }
        return -1;
    }

    private static List<Part> parseBytes(List<String> tokens, int line) {
        List<Part> parts = new ArrayList<>();
        for (String token : tokens) {
            if (token.startsWith("\"")) {
                byte[] raw = token.substring(1, token.length() - 1).getBytes(StandardCharsets.ISO_8859_1);
                for (byte b : raw) {
                    if ((b & 0xff) < 0x20 || (b & 0xff) > 0x7e) {
                        fail("línea " + line + ": el texto entre comillas solo admite ASCII imprimible");
                    }
                }
                parts.add(new Part(raw, null));
            } else if (token.startsWith("{port:") && token.endsWith("}")) {
                parts.add(new Part(null, token.substring(6, token.length() - 1)));
            } else {
                if (token.length() % 2 != 0) {
                    fail("línea " + line + ": \"" + token + "\" no es hexadecimal de bytes completos");
                }
                byte[] data = new byte[token.length() / 2];
                for (int i = 0; i < data.length; i++) {
                    int high = hexDigit(token.charAt(2 * i));
                    int low = hexDigit(token.charAt(2 * i + 1));
                    if (high < 0 || low < 0) {
                        fail("línea " + line + ": \"" + token + "\" no es hexadecimal");
                    }
                    data[i] = (byte) (high << 4 | low);
                }
                parts.add(new Part(data, null));
            }
        }
        return parts;
    }

    private static long number(String token, int line) {
        if (!token.matches("[0-9]+")) {
            fail("línea " + line + ": \"" + token + "\" no es un número válido");
        }
        try {
            return Long.parseLong(token);
        } catch (NumberFormatException error) {
            fail("línea " + line + ": \"" + token + "\" no es un número válido");
            return 0;
        }
    }

    private static void parseConfig(String path) {
        String source = "";
        try {
            source = new String(Files.readAllBytes(Path.of(path)), StandardCharsets.ISO_8859_1);
        } catch (IOException error) {
            fail("no se pudo leer " + path);
        }
        Listener current = null;
        String[] lines = source.split("\n", -1);
        for (int index = 0; index < lines.length; index++) {
            int line = index + 1;
            List<String> tokens = tokenize(lines[index], line);
            if (tokens.isEmpty()) {
                continue;
            }
            String keyword = tokens.get(0);
            List<String> args = tokens.subList(1, tokens.size());
            if (keyword.equals("http") || keyword.equals("tcp") || keyword.equals("closed")) {
                if (args.size() != 1 || !NAME.matcher(args.get(0)).matches()) {
                    fail("línea " + line + ": uso: " + keyword + " NOMBRE");
                }
                if (BY_NAME.containsKey(args.get(0))) {
                    fail("línea " + line + ": el nombre " + args.get(0) + " está repetido");
                }
                current = new Listener(keyword, args.get(0));
                LISTENERS.add(current);
                BY_NAME.put(args.get(0), current);
                continue;
            }
            if (current == null) {
                fail("línea " + line + ": declara antes una escucha (http, tcp o closed)");
            }
            if (current.kind.equals("http")) {
                if (!keyword.equals("reply") || args.isEmpty()) {
                    fail("línea " + line + ": una escucha http solo admite: reply ESTADO BYTES...");
                }
                long status = number(args.get(0), line);
                if (status < 100 || status > 599) {
                    fail("línea " + line + ": estado HTTP inválido");
                }
                current.replies.add(new Reply(line, (int) status, parseBytes(args.subList(1, args.size()), line)));
                continue;
            }
            if (current.kind.equals("closed")) {
                fail("línea " + line + ": una escucha closed no admite instrucciones");
            }
            Step step = new Step(line, keyword);
            switch (keyword) {
                case "expect", "send" -> {
                    if (args.isEmpty()) {
                        fail("línea " + line + ": " + keyword + " necesita bytes");
                    }
                    step.parts = parseBytes(args, line);
                }
                case "send-file" -> {
                    if (args.size() != 3) {
                        fail("línea " + line + ": uso: send-file RUTA DESPLAZAMIENTO LONGITUD");
                    }
                    step.path = args.get(0);
                    step.offset = number(args.get(1), line);
                    step.length = number(args.get(2), line);
                }
                case "sleep", "quiet" -> {
                    if (args.size() != 1) {
                        fail("línea " + line + ": uso: " + keyword + " MILISEGUNDOS");
                    }
                    step.ms = number(args.get(0), line);
                }
                case "mark", "wait" -> {
                    if (args.size() != 1 || !NAME.matcher(args.get(0)).matches()) {
                        fail("línea " + line + ": uso: " + keyword + " EVENTO");
                    }
                    step.event = args.get(0);
                }
                case "close" -> {
                    if (!args.isEmpty()) {
                        fail("línea " + line + ": close no admite argumentos");
                    }
                }
                case "next" -> {
                    if (!args.isEmpty()) {
                        fail("línea " + line + ": next no admite argumentos");
                    }
                    current.scripts.add(new ArrayList<>());
                    continue;
                }
                default -> fail("línea " + line + ": instrucción desconocida \"" + keyword + "\"");
            }
            current.scripts.get(current.scripts.size() - 1).add(step);
        }
        if (LISTENERS.isEmpty()) {
            fail("el guion no declara escuchas");
        }
    }

    private static Object[] resolve(List<Part> parts, int line) {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        int[] groups = new int[parts.size()];
        for (int i = 0; i < parts.size(); i++) {
            Part part = parts.get(i);
            byte[] chunk = part.literal();
            if (part.portOf() != null) {
                Listener target = BY_NAME.get(part.portOf());
                if (target == null) {
                    fail("línea " + line + ": no existe la escucha " + part.portOf());
                }
                chunk = new byte[] {(byte) (target.port >> 8), (byte) target.port};
            }
            data.writeBytes(chunk);
            groups[i] = chunk.length;
        }
        return new Object[] {data.toByteArray(), groups};
    }

    // ------------------------------------------------------------ servidor

    private static void serve(String configPath, String dir) throws Exception {
        parseConfig(configPath);
        for (Listener listener : LISTENERS) {
            ServerSocket server = null;
            try {
                server = new ServerSocket(0, 64, InetAddress.getByName("127.0.0.1"));
            } catch (IOException error) {
                fail("no se pudo escuchar en 127.0.0.1: " + error.getMessage());
            }
            listener.port = server.getLocalPort();
            if (listener.kind.equals("closed")) {
                server.close();
            } else {
                listener.server = server;
            }
        }
        for (Listener listener : LISTENERS) {
            for (Reply reply : listener.replies) {
                reply.body = (byte[]) resolve(reply.parts, reply.line)[0];
            }
            for (List<Step> script : listener.scripts) {
                for (Step step : script) {
                    if (step.parts != null) {
                        Object[] resolved = resolve(step.parts, step.line);
                        step.data = (byte[]) resolved[0];
                        step.groups = (int[]) resolved[1];
                    }
                }
            }
        }
        for (Listener listener : LISTENERS) {
            Path path = Path.of(dir, "port-" + listener.name);
            try {
                Files.writeString(path, listener.port + "\n");
            } catch (IOException error) {
                fail("no se pudo escribir " + path);
            }
        }
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            shutdown();
            System.out.print(report());
            System.out.flush();
        }));
        try {
            Files.writeString(Path.of(dir, "pid"), ProcessHandle.current().pid() + "\n");
        } catch (IOException error) {
            fail("no se pudo escribir el pid");
        }
        for (Listener listener : LISTENERS) {
            if (listener.server != null) {
                Thread thread = new Thread(() -> acceptLoop(listener));
                thread.setDaemon(true);
                thread.start();
            }
        }
        try (OutputStream fifo = new FileOutputStream(Path.of(dir, "fifo").toFile())) {
            fifo.write("ready\n".getBytes(StandardCharsets.US_ASCII));
        } catch (IOException error) {
            fail("no se pudo abrir el aviso de arranque");
        }
        while (true) {
            Thread.sleep(60_000);
        }
    }

    private static void acceptLoop(Listener listener) {
        while (true) {
            Socket conn;
            try {
                conn = listener.server.accept();
            } catch (IOException error) {
                return;
            }
            int index;
            synchronized (listener) {
                if (stopping) {
                    closeQuietly(conn);
                    return;
                }
                index = listener.accepted++;
                listener.conns.add(conn);
            }
            Thread thread = new Thread(() -> {
                try {
                    if (listener.kind.equals("http")) {
                        serveHttp(listener, conn, index);
                    } else {
                        serveTcp(listener, conn, index);
                    }
                } catch (RuntimeException error) {
                    // El informe refleja el estado; un fallo aquí no debe tumbar al ayudante.
                } finally {
                    closeQuietly(conn);
                }
            });
            thread.setDaemon(true);
            synchronized (THREADS) {
                THREADS.add(thread);
            }
            thread.start();
        }
    }

    private static void closeQuietly(Socket socket) {
        try {
            socket.close();
        } catch (IOException error) {
            // Ya estaba cerrado.
        }
    }

    private static boolean joinAll(long deadline) {
        while (true) {
            Thread alive = null;
            synchronized (THREADS) {
                for (Thread thread : THREADS) {
                    if (thread.isAlive()) {
                        alive = thread;
                        break;
                    }
                }
            }
            long left = deadline - System.nanoTime();
            if (alive == null) {
                return true;
            }
            if (left <= 0) {
                return false;
            }
            try {
                alive.join(Math.max(1, Math.min(50, TimeUnit.NANOSECONDS.toMillis(left))));
            } catch (InterruptedException error) {
                return false;
            }
        }
    }

    private static void shutdown() {
        for (Listener listener : LISTENERS) {
            synchronized (listener) {
                if (listener.server != null) {
                    try {
                        listener.server.close();
                    } catch (IOException error) {
                        // Ya estaba cerrado.
                    }
                }
            }
        }
        if (joinAll(System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(STOP_GRACE_MS))) {
            return;
        }
        stopping = true;
        for (Listener listener : LISTENERS) {
            synchronized (listener) {
                for (Socket conn : listener.conns) {
                    closeQuietly(conn);
                }
            }
        }
        joinAll(System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(STOP_GRACE_MS));
    }

    // ------------------------------------------------------------ HTTP

    private static String reason(int status) {
        return switch (status) {
            case 200 -> "OK";
            case 400 -> "Bad Request";
            case 404 -> "Not Found";
            case 500 -> "Internal Server Error";
            case 503 -> "Service Unavailable";
            default -> "Status";
        };
    }

    private static int indexOf(byte[] data, int length, byte[] needle) {
        outer:
        for (int i = 0; i + needle.length <= length; i++) {
            for (int j = 0; j < needle.length; j++) {
                if (data[i + j] != needle[j]) {
                    continue outer;
                }
            }
            return i;
        }
        return -1;
    }

    private static void serveHttp(Listener listener, Socket conn, int index) {
        byte[] crlf2 = {'\r', '\n', '\r', '\n'};
        byte[] head = new byte[MAX_HEADER + 4096];
        int size = 0;
        try {
            conn.setSoTimeout(EXPECT_TIMEOUT_MS);
            InputStream in = conn.getInputStream();
            while (indexOf(head, size, crlf2) < 0 && size < MAX_HEADER) {
                int n = in.read(head, size, 4096);
                if (n < 0) {
                    break;
                }
                size += n;
            }
        } catch (IOException error) {
            // Se analiza lo recibido hasta ahora.
        }
        int end = indexOf(head, size, new byte[] {'\r', '\n'});
        List<String> lines;
        if (end < 0) {
            lines = new ArrayList<>(List.of("http " + listener.name + ": malformed request"));
        } else {
            lines = describeRequest(listener.name, new String(head, 0, end, StandardCharsets.ISO_8859_1));
        }
        int status;
        byte[] body;
        if (index < listener.replies.size()) {
            status = listener.replies.get(index).status;
            body = listener.replies.get(index).body;
        } else {
            String prefix = "http " + listener.name + ": ";
            lines.set(0, lines.get(0).replaceFirst(Pattern.quote(prefix), prefix + "unexpected request: "));
            status = 500;
            body = "no scripted reply".getBytes(StandardCharsets.US_ASCII);
        }
        synchronized (listener) {
            while (listener.requests.size() <= index) {
                listener.requests.add(null);
            }
            listener.requests.set(index, lines);
        }
        String header = "HTTP/1.1 " + status + " " + reason(status) + "\r\nContent-Type: text/plain\r\nContent-Length: "
            + body.length + "\r\nConnection: close\r\n\r\n";
        try {
            OutputStream out = conn.getOutputStream();
            out.write(header.getBytes(StandardCharsets.ISO_8859_1));
            out.write(body);
            out.flush();
            conn.shutdownOutput();
            conn.setSoTimeout(STOP_GRACE_MS);
            InputStream in = conn.getInputStream();
            byte[] sink = new byte[4096];
            while (in.read(sink) >= 0) {
                // Descarta lo que quede hasta que el cliente cierre.
            }
        } catch (IOException error) {
            // El cliente cerró antes; no afecta al informe.
        }
    }

    private static byte[] percentDecode(String text) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '%' && i + 2 < text.length()) {
                int high = hexDigit(text.charAt(i + 1));
                int low = hexDigit(text.charAt(i + 2));
                if (high >= 0 && low >= 0) {
                    out.write(high << 4 | low);
                    i += 2;
                    continue;
                }
            }
            out.write(c & 0xff);
        }
        return out.toByteArray();
    }

    private static String canonical(byte[] data) {
        StringBuilder b = new StringBuilder();
        for (byte raw : data) {
            int c = raw & 0xff;
            if (c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-' || c == '.' || c == '_' || c == '~') {
                b.append((char) c);
            } else {
                b.append(String.format("%%%02X", c));
            }
        }
        return b.toString();
    }

    private static List<String> describeRequest(String name, String requestLine) {
        String[] fields = requestLine.split(" ", -1);
        if (fields.length != 3) {
            return new ArrayList<>(List.of("http " + name + ": malformed request"));
        }
        String method = fields[0];
        String target = fields[1];
        if (target.startsWith("http://")) {
            String rest = target.substring("http://".length());
            int slash = rest.indexOf('/');
            target = slash >= 0 ? rest.substring(slash) : "/";
        }
        int question = target.indexOf('?');
        String path = question >= 0 ? target.substring(0, question) : target;
        String query = question >= 0 ? target.substring(question + 1) : "";
        List<String> lines = new ArrayList<>();
        lines.add("http " + name + ": " + method + " " + path);
        List<String[]> params = new ArrayList<>();
        for (String piece : query.split("&", -1)) {
            if (piece.isEmpty()) {
                continue;
            }
            int equals = piece.indexOf('=');
            String key = equals >= 0 ? piece.substring(0, equals) : piece;
            String text = canonical(percentDecode(key));
            if (equals >= 0) {
                text += "=" + canonical(percentDecode(piece.substring(equals + 1)));
            }
            params.add(new String[] {canonical(percentDecode(key)), text});
        }
        params.sort((a, b) -> a[0].compareTo(b[0]));
        for (String[] param : params) {
            lines.add("  " + param[1]);
        }
        return lines;
    }

    // ------------------------------------------------------------ TCP

    private static String hex(byte[] data, int from, int to) {
        StringBuilder b = new StringBuilder();
        for (int i = from; i < to; i++) {
            b.append(String.format("%02x", data[i] & 0xff));
        }
        return b.toString();
    }

    private static String grouped(byte[] data, int length, int[] groups) {
        List<String> fields = new ArrayList<>();
        int offset = 0;
        for (int size : groups) {
            if (offset >= length) {
                break;
            }
            int end = Math.min(offset + size, length);
            if (end > offset) {
                fields.add(hex(data, offset, end));
            }
            offset = end;
        }
        if (offset < length) {
            fields.add(hex(data, offset, length));
        }
        return fields.isEmpty() ? "nothing" : String.join(" ", fields);
    }

    private static CountDownLatch mark(String event) {
        synchronized (MARKS) {
            return MARKS.computeIfAbsent(event, key -> new CountDownLatch(1));
        }
    }

    private static void serveTcp(Listener listener, Socket conn, int index) {
        if (index >= listener.scripts.size()) {
            synchronized (listener) {
                listener.extra.add("unexpected connection");
            }
            return;
        }
        String status = runScript(conn, listener.scripts.get(index));
        synchronized (listener) {
            while (listener.statuses.size() <= index) {
                listener.statuses.add("");
            }
            listener.statuses.set(index, status);
        }
    }

    private static String runScript(Socket conn, List<Step> script) {
        InputStream in;
        OutputStream out;
        try {
            in = conn.getInputStream();
            out = conn.getOutputStream();
        } catch (IOException error) {
            return "line " + (script.isEmpty() ? 0 : script.get(0).line) + ": connection closed by the client";
        }
        for (Step step : script) {
            String interrupted = "line " + step.line + ": interrupted when the swarm stopped";
            switch (step.kind) {
                case "expect" -> {
                    byte[] got = new byte[step.data.length];
                    int size = 0;
                    boolean timedOut = false;
                    while (size < got.length) {
                        int n;
                        try {
                            conn.setSoTimeout(EXPECT_TIMEOUT_MS);
                            n = in.read(got, size, got.length - size);
                        } catch (SocketTimeoutException error) {
                            timedOut = true;
                            break;
                        } catch (IOException error) {
                            break;
                        }
                        if (n < 0) {
                            break;
                        }
                        size += n;
                    }
                    if (size < got.length) {
                        if (stopping) {
                            return interrupted;
                        }
                        String what = timedOut ? "no data for 10 seconds" : "connection closed by the client";
                        return "line " + step.line + ": " + what + " (expected " + grouped(step.data, step.data.length, step.groups)
                            + ", received " + grouped(got, size, step.groups) + ")";
                    }
                    if (!Arrays.equals(got, step.data)) {
                        return "line " + step.line + ": expected " + grouped(step.data, step.data.length, step.groups)
                            + ", received " + grouped(got, size, step.groups);
                    }
                }
                case "send", "send-file" -> {
                    byte[] data = step.data;
                    if (step.kind.equals("send-file")) {
                        try (RandomAccessFile file = new RandomAccessFile(step.path, "r")) {
                            data = new byte[(int) step.length];
                            if (step.offset + step.length > file.length()) {
                                return "line " + step.line + ": cannot read " + step.length + " bytes at " + step.offset + " from " + step.path;
                            }
                            file.seek(step.offset);
                            file.readFully(data);
                        } catch (IOException error) {
                            return "line " + step.line + ": cannot read " + step.path;
                        }
                    }
                    try {
                        out.write(data);
                        out.flush();
                    } catch (IOException error) {
                        if (stopping) {
                            return interrupted;
                        }
                        return "line " + step.line + ": could not send (connection closed by the client)";
                    }
                }
                case "sleep" -> {
                    long until = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(step.ms);
                    while (System.nanoTime() < until) {
                        if (stopping) {
                            return interrupted;
                        }
                        try {
                            Thread.sleep(Math.max(1, Math.min(20, TimeUnit.NANOSECONDS.toMillis(until - System.nanoTime()))));
                        } catch (InterruptedException error) {
                            return interrupted;
                        }
                    }
                }
                case "quiet" -> {
                    byte[] buffer = new byte[SHOWN_EXTRA];
                    int n;
                    try {
                        conn.setSoTimeout((int) Math.max(1, step.ms));
                        n = in.read(buffer);
                    } catch (SocketTimeoutException error) {
                        continue;
                    } catch (IOException error) {
                        n = -1;
                    }
                    if (n > 0) {
                        return "line " + step.line + ": expected silence, received " + hex(buffer, 0, n);
                    }
                    if (stopping) {
                        return interrupted;
                    }
                    return "line " + step.line + ": connection closed by the client (expected silence)";
                }
                case "mark" -> mark(step.event).countDown();
                case "wait" -> {
                    CountDownLatch latch = mark(step.event);
                    long until = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(WAIT_TIMEOUT_MS);
                    try {
                        while (!latch.await(20, TimeUnit.MILLISECONDS)) {
                            if (stopping) {
                                return interrupted;
                            }
                            if (System.nanoTime() >= until) {
                                return "line " + step.line + ": timed out waiting for " + step.event;
                            }
                        }
                    } catch (InterruptedException error) {
                        return interrupted;
                    }
                }
                case "close" -> {
                    closeQuietly(conn);
                    return "script complete";
                }
                default -> throw new IllegalStateException(step.kind);
            }
        }
        // Fin del guion: el par sigue conectado hasta que el cliente cierre.
        byte[] buffer = new byte[4096];
        ByteArrayOutputStream extra = new ByteArrayOutputStream();
        long total = 0;
        try {
            conn.setSoTimeout(0);
            while (true) {
                int n = in.read(buffer);
                if (n < 0) {
                    break;
                }
                total += n;
                int take = Math.min(n, SHOWN_EXTRA - extra.size());
                if (take > 0) {
                    extra.write(buffer, 0, take);
                }
            }
        } catch (IOException error) {
            // Cierre del cliente o del enjambre.
        }
        if (total > 0) {
            byte[] shown = extra.toByteArray();
            return "extra bytes after the script: " + hex(shown, 0, shown.length) + (total > shown.length ? "..." : "");
        }
        return "script complete";
    }

    // ------------------------------------------------------------ informe

    private static String report() {
        StringBuilder b = new StringBuilder();
        for (Listener listener : LISTENERS) {
            synchronized (listener) {
                if (listener.kind.equals("http")) {
                    if (listener.requests.isEmpty()) {
                        b.append("http ").append(listener.name).append(": no request\n");
                    }
                    for (List<String> lines : listener.requests) {
                        if (lines != null) {
                            for (String line : lines) {
                                b.append(line).append('\n');
                            }
                        }
                    }
                } else if (listener.kind.equals("tcp")) {
                    for (int i = 0; i < listener.scripts.size(); i++) {
                        String label = "tcp " + listener.name + (listener.scripts.size() > 1 ? " #" + (i + 1) : "");
                        String status = "no connection";
                        if (i < listener.statuses.size() && !listener.statuses.get(i).isEmpty()) {
                            status = listener.statuses.get(i);
                        } else if (i < listener.accepted) {
                            status = "interrupted when the swarm stopped";
                        }
                        b.append(label).append(": ").append(status).append('\n');
                    }
                    for (String extra : listener.extra) {
                        b.append("tcp ").append(listener.name).append(": ").append(extra).append('\n');
                    }
                }
            }
        }
        return b.toString();
    }

    // ------------------------------------------------------------ cmp

    private static void compareFiles(String expectedPath, String actualPath) {
        byte[] expected = new byte[0];
        try {
            expected = Files.readAllBytes(Path.of(expectedPath));
        } catch (IOException error) {
            fail("no se pudo leer " + expectedPath);
        }
        byte[] actual;
        try {
            actual = Files.readAllBytes(Path.of(actualPath));
        } catch (IOException error) {
            System.out.println(actualPath + ": missing");
            return;
        }
        int limit = Math.min(expected.length, actual.length);
        for (int i = 0; i < limit; i++) {
            if (expected[i] != actual[i]) {
                System.out.println(actualPath + ": first difference at byte " + i);
                return;
            }
        }
        if (actual.length != expected.length) {
            System.out.println(actualPath + ": " + actual.length + " bytes, expected " + expected.length);
            return;
        }
        System.out.println(actualPath + ": identical (" + actual.length + " bytes)");
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 3 && args[0].equals("serve")) {
            serve(args[1], args[2]);
        } else if (args.length == 3 && args[0].equals("cmp")) {
            compareFiles(args[1], args[2]);
        } else {
            fail("uso: swarm-helper serve CONFIG DIR | swarm-helper cmp ESPERADO OBTENIDO");
        }
    }
}
