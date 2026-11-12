/*
 * Arnés de pruebas de Shipcode para http-server. No lo modifiques.
 *
 * Uso (desde la raíz del proyecto, después del build):
 *
 *     ./.shipcode/harness ./.shipcode/server < escenario.txt
 *
 * Lee un escenario por stdin, crea un directorio temporal con los archivos del
 * escenario, arranca tu servidor con `--port N --directory DIR` en un puerto
 * libre de 127.0.0.1, espera a que acepte conexiones y ejecuta los comandos con
 * un cliente TCP propio. Imprime en stdout una transcripción de lo enviado y lo
 * recibido. Lo que tu servidor escribe en stdout y stderr se guarda en un
 * archivo y, al terminar, se copia al stderr del arnés (hasta 64 KiB). El
 * README documenta el lenguaje de escenarios y el formato de la transcripción.
 * Los arneses de C, Go, Python y Rust se comportan exactamente igual.
 */
#define _POSIX_C_SOURCE 200809L
#define _DARWIN_C_SOURCE

#include <arpa/inet.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#define READ_DEADLINE_MS 5000
#define WRITE_DEADLINE_MS 5000
#define START_DEADLINE_MS 10000
#define STOP_GRACE_MS 2000
#define CONNECT_TIMEOUT_MS 5000
#define MAX_REPEAT 1000000L
#define MAX_DATA (8L * 1024 * 1024)
#define MAX_SLEEP_MS 10000L
#define MAX_RECV (16L * 1024 * 1024)
#define MAX_CONNECTIONS 64
#define MAX_LOG 65536L
#define READ_CHUNK 65536
#define RECV_EOF (-1L)

/* ------------------------------------------------------------------------ */
/* Utilidades */

typedef struct {
    unsigned char *data;
    size_t len;
    size_t cap;
} buffer;

static char failure_message[2048];

/* Guarda el mensaje de error; quien llama devuelve -1. */
static int fail(const char *format, ...) {
    va_list args;
    va_start(args, format);
    vsnprintf(failure_message, sizeof failure_message, format, args);
    va_end(args);
    return -1;
}

static void out_of_memory(void) {
    fputs("error: sin memoria\n", stderr);
    exit(1);
}

static void append(buffer *b, const void *data, size_t len) {
    if (b->len + len + 1 > b->cap) {
        size_t cap = b->cap ? b->cap : 64;
        while (b->len + len + 1 > cap) cap *= 2;
        unsigned char *grown = realloc(b->data, cap);
        if (!grown) out_of_memory();
        b->data = grown;
        b->cap = cap;
    }
    if (len) memcpy(b->data + b->len, data, len);
    b->len += len;
    b->data[b->len] = 0;
}

static void append_byte(buffer *b, unsigned char c) { append(b, &c, 1); }

static void consume(buffer *b, size_t len) {
    memmove(b->data, b->data + len, b->len - len);
    b->len -= len;
}

static long long now_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (long long)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

static void sleep_ms(long ms) {
    struct timespec ts = {ms / 1000, (ms % 1000) * 1000000L};
    while (nanosleep(&ts, &ts) == -1 && errno == EINTR) {
    }
}

/* ------------------------------------------------------------------------ */
/* Lectura del escenario */

enum { TOKEN_WORD, TOKEN_STRING };
enum { CMD_FILE, CMD_START, CMD_STOP, CMD_SLEEP, CMD_CONNECT, CMD_CLOSE, CMD_SEND, CMD_RECV };

typedef struct {
    int kind;
    buffer value;
    long repeat;
} token;

typedef struct {
    int line;
    int type;
    char name[17];
    buffer arg;
    buffer data;
    long count;
} command;

static int scenario_error(int line, const char *detail) {
    return fail("escenario, línea %d: %s", line, detail);
}

static int is_hex(unsigned char c) {
    return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'F') || (c >= 'a' && c <= 'f');
}

static int hex_value(unsigned char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return c - 'a' + 10;
}

static int is_digit(unsigned char c) { return c >= '0' && c <= '9'; }

static int tokenize(const unsigned char *text, size_t n, int line, token **out, size_t *count) {
    size_t i = 0, used = 0, cap = 8;
    token *tokens = calloc(cap, sizeof *tokens);
    if (!tokens) out_of_memory();
    while (i < n) {
        unsigned char c = text[i];
        if (c == ' ' || c == '\t') {
            i++;
            continue;
        }
        if (used == cap) {
            cap *= 2;
            token *grown = realloc(tokens, cap * sizeof *tokens);
            if (!grown) out_of_memory();
            tokens = grown;
        }
        token *t = &tokens[used];
        memset(t, 0, sizeof *t);
        t->repeat = 1;
        if (c == '"') {
            int closed = 0;
            t->kind = TOKEN_STRING;
            append(&t->value, "", 0);
            i++;
            while (i < n) {
                c = text[i];
                if (c == '"') {
                    closed = 1;
                    i++;
                    break;
                }
                if (c == '\\') {
                    if (i + 1 >= n) return scenario_error(line, "escape inválido");
                    unsigned char e = text[i + 1];
                    if (e == 'n') append_byte(&t->value, '\n');
                    else if (e == 'r') append_byte(&t->value, '\r');
                    else if (e == 't') append_byte(&t->value, '\t');
                    else if (e == '\\') append_byte(&t->value, '\\');
                    else if (e == '"') append_byte(&t->value, '"');
                    else if (e == 'x') {
                        if (i + 3 >= n || !is_hex(text[i + 2]) || !is_hex(text[i + 3]))
                            return scenario_error(line, "escape inválido");
                        append_byte(&t->value, (unsigned char)(hex_value(text[i + 2]) * 16 + hex_value(text[i + 3])));
                        i += 4;
                        continue;
                    } else
                        return scenario_error(line, "escape inválido");
                    i += 2;
                    continue;
                }
                append_byte(&t->value, c);
                i++;
            }
            if (!closed) return scenario_error(line, "cadena sin cerrar");
            if (i < n && text[i] == '*') {
                size_t start = ++i;
                while (i < n && is_digit(text[i])) i++;
                if (i == start || i - start > 7) return scenario_error(line, "repetición inválida");
                t->repeat = 0;
                for (size_t k = start; k < i; k++) t->repeat = t->repeat * 10 + (text[k] - '0');
                if (t->repeat < 1 || t->repeat > MAX_REPEAT) return scenario_error(line, "repetición inválida");
            }
            if (i < n && text[i] != ' ' && text[i] != '\t') return scenario_error(line, "argumentos inválidos");
            used++;
            continue;
        }
        size_t start = i;
        while (i < n && text[i] != ' ' && text[i] != '\t' && text[i] != '"') i++;
        if (i < n && text[i] == '"') return scenario_error(line, "argumentos inválidos");
        t->kind = TOKEN_WORD;
        append(&t->value, text + start, i - start);
        used++;
    }
    *out = tokens;
    *count = used;
    return 0;
}

static int word_is(const token *t, const char *word) {
    return t->kind == TOKEN_WORD && t->value.len == strlen(word) && memcmp(t->value.data, word, t->value.len) == 0;
}

static int is_name(const token *t) {
    if (t->value.len < 1 || t->value.len > 16) return 0;
    if (t->value.data[0] < 'a' || t->value.data[0] > 'z') return 0;
    for (size_t i = 0; i < t->value.len; i++) {
        unsigned char c = t->value.data[i];
        if (!((c >= 'a' && c <= 'z') || is_digit(c))) return 0;
    }
    return 1;
}

static int number(const token *t, long low, long high, int line, long *value) {
    if (t->value.len == 0 || t->value.len > 9) return scenario_error(line, "argumentos inválidos");
    long v = 0;
    for (size_t i = 0; i < t->value.len; i++) {
        if (!is_digit(t->value.data[i])) return scenario_error(line, "argumentos inválidos");
        v = v * 10 + (t->value.data[i] - '0');
    }
    if (v < low || v > high) return scenario_error(line, "argumentos inválidos");
    *value = v;
    return 0;
}

static int data_value(const token *tokens, size_t count, int line, buffer *out) {
    if (count == 0) return scenario_error(line, "argumentos inválidos");
    long total = 0;
    for (size_t i = 0; i < count; i++) {
        if (tokens[i].kind != TOKEN_STRING) return scenario_error(line, "argumentos inválidos");
        total += (long)tokens[i].value.len * tokens[i].repeat;
        if (total > MAX_DATA) return scenario_error(line, "argumentos inválidos");
    }
    append(out, "", 0);
    for (size_t i = 0; i < count; i++)
        for (long r = 0; r < tokens[i].repeat; r++) append(out, tokens[i].value.data, tokens[i].value.len);
    return 0;
}

static int valid_path(const buffer *path) {
    if (path->len == 0 || memchr(path->data, 0, path->len) || path->data[0] == '/') return 0;
    size_t start = 0;
    for (size_t i = 0; i <= path->len; i++) {
        if (i == path->len || path->data[i] == '/') {
            size_t len = i - start;
            const unsigned char *part = path->data + start;
            if (len == 0 || (len == 1 && part[0] == '.') || (len == 2 && part[0] == '.' && part[1] == '.')) return 0;
            start = i + 1;
        }
    }
    return 1;
}

static void free_tokens(token *tokens, size_t count) {
    for (size_t i = 0; i < count; i++) free(tokens[i].value.data);
    free(tokens);
}

static int parse_line(const unsigned char *text, size_t n, int line, command *cmd) {
    token *tokens = NULL;
    size_t count = 0;
    int result = 0;
    if (tokenize(text, n, line, &tokens, &count) != 0) {
        free(tokens);
        return -1;
    }
    memset(cmd, 0, sizeof *cmd);
    cmd->line = line;
    token *args = tokens + 1;
    size_t nargs = count - 1;
    if (tokens[0].kind != TOKEN_WORD) {
        result = scenario_error(line, "comando desconocido");
    } else if (word_is(&tokens[0], "start") || word_is(&tokens[0], "stop")) {
        cmd->type = word_is(&tokens[0], "start") ? CMD_START : CMD_STOP;
        if (nargs != 0) result = scenario_error(line, "argumentos inválidos");
    } else if (word_is(&tokens[0], "connect") || word_is(&tokens[0], "close")) {
        cmd->type = word_is(&tokens[0], "connect") ? CMD_CONNECT : CMD_CLOSE;
        if (nargs != 1 || args[0].kind != TOKEN_WORD) result = scenario_error(line, "argumentos inválidos");
        else if (!is_name(&args[0])) result = scenario_error(line, "nombre de conexión inválido");
        else memcpy(cmd->name, args[0].value.data, args[0].value.len);
    } else if (word_is(&tokens[0], "send")) {
        cmd->type = CMD_SEND;
        if (nargs < 2 || args[0].kind != TOKEN_WORD) result = scenario_error(line, "argumentos inválidos");
        else if (!is_name(&args[0])) result = scenario_error(line, "nombre de conexión inválido");
        else {
            memcpy(cmd->name, args[0].value.data, args[0].value.len);
            result = data_value(args + 1, nargs - 1, line, &cmd->data);
        }
    } else if (word_is(&tokens[0], "recv")) {
        cmd->type = CMD_RECV;
        if (nargs != 2 || args[0].kind != TOKEN_WORD || args[1].kind != TOKEN_WORD)
            result = scenario_error(line, "argumentos inválidos");
        else if (!is_name(&args[0])) result = scenario_error(line, "nombre de conexión inválido");
        else {
            memcpy(cmd->name, args[0].value.data, args[0].value.len);
            if (word_is(&args[1], "eof")) cmd->count = RECV_EOF;
            else result = number(&args[1], 1, MAX_RECV, line, &cmd->count);
        }
    } else if (word_is(&tokens[0], "sleep")) {
        cmd->type = CMD_SLEEP;
        if (nargs != 1 || args[0].kind != TOKEN_WORD) result = scenario_error(line, "argumentos inválidos");
        else result = number(&args[0], 0, MAX_SLEEP_MS, line, &cmd->count);
    } else if (word_is(&tokens[0], "file")) {
        cmd->type = CMD_FILE;
        if (nargs < 2) result = scenario_error(line, "argumentos inválidos");
        else if (args[0].repeat != 1 || !valid_path(&args[0].value))
            result = scenario_error(line, "ruta de archivo inválida");
        else {
            append(&cmd->arg, args[0].value.data, args[0].value.len);
            result = data_value(args + 1, nargs - 1, line, &cmd->data);
        }
    } else {
        result = scenario_error(line, "comando desconocido");
    }
    free_tokens(tokens, count);
    return result;
}

static int parse(const buffer *script, command **out, size_t *count) {
    size_t used = 0, cap = 16, start = 0;
    int line = 0;
    command *commands = calloc(cap, sizeof *commands);
    if (!commands) out_of_memory();
    while (start <= script->len) {
        size_t end = start;
        while (end < script->len && script->data[end] != '\n') end++;
        line++;
        size_t a = start, b = end;
        if (b > a && script->data[b - 1] == '\r') b--;
        while (a < b && (script->data[a] == ' ' || script->data[a] == '\t')) a++;
        while (b > a && (script->data[b - 1] == ' ' || script->data[b - 1] == '\t')) b--;
        if (b > a && script->data[a] != '#') {
            if (used == cap) {
                cap *= 2;
                command *grown = realloc(commands, cap * sizeof *commands);
                if (!grown) out_of_memory();
                commands = grown;
            }
            if (parse_line(script->data + a, b - a, line, &commands[used]) != 0) return -1;
            used++;
        }
        start = end + 1;
    }
    *out = commands;
    *count = used;
    return 0;
}

/* ------------------------------------------------------------------------ */
/* Transcripción */

static void emit(const char *name, const char *arrow, const unsigned char *data, size_t len) {
    if (len == 0) return;
    int open = 0;
    for (size_t i = 0; i < len; i++) {
        unsigned char c = data[i];
        if (!open) {
            printf("%s %s ", name, arrow);
            open = 1;
        }
        if (c == '\n') {
            fputs("\\n\n", stdout);
            open = 0;
        } else if (c == '\r') fputs("\\r", stdout);
        else if (c == '\t') fputs("\\t", stdout);
        else if (c == '\\') fputs("\\\\", stdout);
        else if (c >= 0x20 && c <= 0x7e) putchar(c);
        else printf("\\x%02x", c);
    }
    if (open) putchar('\n');
}

/* ------------------------------------------------------------------------ */
/* Servidor */

typedef struct {
    char **argv;
    int argc;
    char directory[4096];
    char log[4096];
    int port;
    pid_t pid;
    int status;
    int starts;
} server_t;

static volatile sig_atomic_t server_group = 0;

static int bind_loopback(int port, int *out_port) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return -1;
    fcntl(fd, F_SETFD, FD_CLOEXEC);
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof addr);
    addr.sin_family = AF_INET;
    addr.sin_port = htons((unsigned short)port);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    int result = bind(fd, (struct sockaddr *)&addr, sizeof addr);
    if (result == 0 && out_port) {
        socklen_t len = sizeof addr;
        result = getsockname(fd, (struct sockaddr *)&addr, &len);
        *out_port = ntohs(addr.sin_port);
    }
    close(fd);
    return result;
}

static int free_port(int *port) {
    if (bind_loopback(0, port) != 0) return fail("no se pudo elegir un puerto libre");
    return 0;
}

static int port_taken(int port) { return bind_loopback(port, NULL) != 0; }

static const char *describe(int status) {
    static char text[64];
    if (WIFSIGNALED(status)) snprintf(text, sizeof text, "señal %d", WTERMSIG(status));
    else snprintf(text, sizeof text, "código %d", WEXITSTATUS(status));
    return text;
}

/* Conecta con un tiempo límite; devuelve el descriptor o -1. */
static int connect_loopback(int port, int timeout_ms) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return -1;
    fcntl(fd, F_SETFD, FD_CLOEXEC);
    fcntl(fd, F_SETFL, fcntl(fd, F_GETFL) | O_NONBLOCK);
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof addr);
    addr.sin_family = AF_INET;
    addr.sin_port = htons((unsigned short)port);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (connect(fd, (struct sockaddr *)&addr, sizeof addr) == 0) return fd;
    if (errno != EINPROGRESS) {
        close(fd);
        return -1;
    }
    struct pollfd p = {fd, POLLOUT, 0};
    int error = 0;
    socklen_t len = sizeof error;
    if (poll(&p, 1, timeout_ms) != 1 || getsockopt(fd, SOL_SOCKET, SO_ERROR, &error, &len) != 0 || error != 0) {
        close(fd);
        return -1;
    }
    return fd;
}

static int spawn(server_t *s) {
    char port[16];
    snprintf(port, sizeof port, "%d", s->port);
    char **argv = calloc((size_t)s->argc + 5, sizeof *argv);
    if (!argv) out_of_memory();
    for (int i = 0; i < s->argc; i++) argv[i] = s->argv[i];
    argv[s->argc] = "--port";
    argv[s->argc + 1] = port;
    argv[s->argc + 2] = "--directory";
    argv[s->argc + 3] = s->directory;
    /* La salida del servidor va a un archivo, nunca a las tuberías del arnés:
     * un proceso que sobreviviera no las dejaría abiertas. */
    int log = open(s->log, O_WRONLY | O_CREAT | O_APPEND, 0644);
    if (log < 0) {
        free(argv);
        return fail("no se pudo crear el registro del servidor");
    }
    fcntl(log, F_SETFD, FD_CLOEXEC);
    /* Una tubería con cierre en exec avisa si exec falló. */
    int report[2];
    if (pipe(report) != 0) {
        free(argv);
        close(log);
        return fail("no se pudo iniciar el servidor: comando no encontrado o no ejecutable");
    }
    fcntl(report[0], F_SETFD, FD_CLOEXEC);
    fcntl(report[1], F_SETFD, FD_CLOEXEC);
    fflush(stdout);
    pid_t pid = fork();
    if (pid == 0) {
        setpgid(0, 0);
        int null = open("/dev/null", O_RDONLY);
        if (null >= 0) dup2(null, 0);
        dup2(log, 1);
        dup2(log, 2);
        signal(SIGPIPE, SIG_DFL);
        close(report[0]);
        execvp(argv[0], argv);
        int code = errno;
        if (write(report[1], &code, sizeof code) < 0) {
        }
        _exit(127);
    }
    free(argv);
    close(log);
    close(report[1]);
    if (pid < 0) {
        close(report[0]);
        return fail("no se pudo iniciar el servidor: comando no encontrado o no ejecutable");
    }
    setpgid(pid, pid);
    int code;
    ssize_t got;
    do got = read(report[0], &code, sizeof code);
    while (got < 0 && errno == EINTR);
    close(report[0]);
    if (got > 0) {
        waitpid(pid, NULL, 0);
        return fail("no se pudo iniciar el servidor: comando no encontrado o no ejecutable");
    }
    s->pid = pid;
    server_group = pid;
    return 0;
}

static int exited(server_t *s) {
    if (s->pid == 0) return 0;
    int status;
    pid_t r = waitpid(s->pid, &status, WNOHANG);
    if (r == s->pid) {
        s->status = status;
        return 1;
    }
    return 0;
}

static void signal_group(server_t *s, int sig) {
    if (s->pid > 0) kill(-s->pid, sig);
}

/* Termina también los procesos hijos que el servidor haya creado. */
static void forget(server_t *s) {
    signal_group(s, SIGKILL);
    s->pid = 0;
    server_group = 0;
}

static int server_start(server_t *s) {
    if (s->pid != 0) return fail("el servidor ya está en marcha");
    int first = s->port == 0;
    if (first && free_port(&s->port) != 0) return -1;
    s->starts++;
    int attempts = 0;
    if (spawn(s) != 0) return -1;
    long long deadline = now_ms() + START_DEADLINE_MS;
    for (;;) {
        if (exited(s)) {
            int status = s->status;
            forget(s);
            if (first && attempts < 2 && port_taken(s->port)) {
                attempts++;
                if (free_port(&s->port) != 0 || spawn(s) != 0) return -1;
                deadline = now_ms() + START_DEADLINE_MS;
                continue;
            }
            fail("el servidor terminó (%s) antes de aceptar conexiones en 127.0.0.1:%d%s", describe(status), s->port,
                 s->starts > 1
                     ? "; si bind falló con «address already in use», activa SO_REUSEADDR antes de bind"
                     : "");
            return -1;
        }
        int probe = connect_loopback(s->port, 500);
        if (probe >= 0) {
            close(probe);
            return 0;
        }
        if (now_ms() >= deadline)
            return fail("el servidor no aceptó conexiones en 127.0.0.1:%d en %d ms", s->port, START_DEADLINE_MS);
        sleep_ms(20);
    }
}

static int check_alive(server_t *s) {
    if (s->pid == 0) return 0;
    if (exited(s)) {
        int status = s->status;
        forget(s);
        return fail("el servidor terminó inesperadamente (%s)", describe(status));
    }
    return 0;
}

static int server_stop(server_t *s) {
    if (s->pid == 0) return fail("el servidor no está en marcha");
    if (check_alive(s) != 0) return -1;
    signal_group(s, SIGTERM);
    long long deadline = now_ms() + STOP_GRACE_MS;
    while (!exited(s)) {
        if (now_ms() >= deadline) {
            signal_group(s, SIGKILL);
            waitpid(s->pid, NULL, 0);
            break;
        }
        sleep_ms(10);
    }
    forget(s);
    return 0;
}

static void server_kill(server_t *s) {
    if (s->pid != 0) {
        signal_group(s, SIGKILL);
        waitpid(s->pid, NULL, 0);
        forget(s);
    }
}

/* ------------------------------------------------------------------------ */
/* Conexiones */

typedef struct {
    int used;
    char name[17];
    int fd;
    buffer pending;
    int eof;
} connection;

static connection connections[MAX_CONNECTIONS];

static connection *find(const char *name) {
    for (int i = 0; i < MAX_CONNECTIONS; i++)
        if (connections[i].used && strcmp(connections[i].name, name) == 0) return &connections[i];
    return NULL;
}

static void drop(connection *c) {
    close(c->fd);
    free(c->pending.data);
    memset(c, 0, sizeof *c);
}

static int send_all(connection *c, const buffer *data) {
    size_t sent = 0;
    long long deadline = now_ms() + WRITE_DEADLINE_MS;
    while (sent < data->len) {
        ssize_t n = write(c->fd, data->data + sent, data->len - sent);
        if (n > 0) {
            sent += (size_t)n;
            continue;
        }
        if (n < 0 && errno == EINTR) continue;
        if (n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK)) {
            long long remaining = deadline - now_ms();
            struct pollfd p = {c->fd, POLLOUT, 0};
            if (remaining <= 0 || poll(&p, 1, (int)remaining) == 0) {
                printf("%s timeout\n", c->name);
                return fail("%s: se agotó el tiempo de espera (%d ms) al enviar", c->name, WRITE_DEADLINE_MS);
            }
            continue;
        }
        /* El servidor ya cerró: la siguiente lectura lo mostrará como eof. */
        return 0;
    }
    return 0;
}

static int receive(connection *c, long count) {
    long long deadline = now_ms() + READ_DEADLINE_MS;
    unsigned char chunk[READ_CHUNK];
    for (;;) {
        if (count != RECV_EOF && c->pending.len >= (size_t)count) {
            emit(c->name, "<", c->pending.data, (size_t)count);
            consume(&c->pending, (size_t)count);
            return 0;
        }
        if (c->eof) {
            emit(c->name, "<", c->pending.data, c->pending.len);
            c->pending.len = 0;
            printf("%s eof\n", c->name);
            return 0;
        }
        long long remaining = deadline - now_ms();
        if (remaining <= 0) {
            size_t got = c->pending.len;
            emit(c->name, "<", c->pending.data, c->pending.len);
            c->pending.len = 0;
            printf("%s timeout\n", c->name);
            if (count == RECV_EOF)
                return fail("%s: se agotó el tiempo de espera (%d ms) esperando el cierre de la conexión (llegaron "
                            "%zu bytes)",
                            c->name, READ_DEADLINE_MS, got);
            return fail("%s: se agotó el tiempo de espera (%d ms): se esperaban %ld bytes y llegaron %zu", c->name,
                        READ_DEADLINE_MS, count, got);
        }
        struct pollfd p = {c->fd, POLLIN, 0};
        int ready = poll(&p, 1, (int)remaining);
        if (ready <= 0) continue;
        ssize_t n = read(c->fd, chunk, sizeof chunk);
        if (n > 0) append(&c->pending, chunk, (size_t)n);
        else if (n == 0 || (errno != EINTR && errno != EAGAIN && errno != EWOULDBLOCK)) c->eof = 1;
    }
}

static int write_file(const char *directory, const buffer *path, const buffer *data) {
    char target[8192];
    if (strlen(directory) + path->len + 2 > sizeof target)
        return fail("no se pudo escribir el archivo %s", (const char *)path->data);
    snprintf(target, sizeof target, "%s/%s", directory, (const char *)path->data);
    for (char *slash = strchr(target + strlen(directory) + 1, '/'); slash; slash = strchr(slash + 1, '/')) {
        *slash = 0;
        if (mkdir(target, 0755) != 0 && errno != EEXIST) {
            *slash = '/';
            return fail("no se pudo escribir el archivo %s", (const char *)path->data);
        }
        *slash = '/';
    }
    FILE *f = fopen(target, "wb");
    if (!f) return fail("no se pudo escribir el archivo %s", (const char *)path->data);
    int ok = fwrite(data->data, 1, data->len, f) == data->len;
    if (fclose(f) != 0 || !ok) return fail("no se pudo escribir el archivo %s", (const char *)path->data);
    return 0;
}

static int run(command *commands, size_t count, server_t *s) {
    for (size_t i = 0; i < count; i++) {
        command *cmd = &commands[i];
        connection *c = NULL;
        switch (cmd->type) {
        case CMD_FILE:
            if (write_file(s->directory, &cmd->arg, &cmd->data) != 0) return -1;
            break;
        case CMD_START:
            if (server_start(s) != 0) return -1;
            fputs("server start\n", stdout);
            break;
        case CMD_STOP:
            if (server_stop(s) != 0) return -1;
            fputs("server stop\n", stdout);
            break;
        case CMD_SLEEP:
            sleep_ms(cmd->count);
            break;
        case CMD_CONNECT: {
            if (find(cmd->name)) return fail("%s: la conexión ya está abierta", cmd->name);
            int slot = -1;
            for (int k = 0; k < MAX_CONNECTIONS && slot < 0; k++)
                if (!connections[k].used) slot = k;
            if (slot < 0) return fail("%s: demasiadas conexiones abiertas", cmd->name);
            if (s->port == 0) return fail("el servidor no está en marcha");
            int fd = connect_loopback(s->port, CONNECT_TIMEOUT_MS);
            if (fd < 0) return fail("%s: no se pudo conectar a 127.0.0.1:%d", cmd->name, s->port);
            int one = 1;
            setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
            c = &connections[slot];
            memset(c, 0, sizeof *c);
            c->used = 1;
            c->fd = fd;
            strcpy(c->name, cmd->name);
            printf("%s connect\n", cmd->name);
            break;
        }
        case CMD_CLOSE:
            c = find(cmd->name);
            if (!c) return fail("%s: la conexión no está abierta", cmd->name);
            drop(c);
            printf("%s close\n", cmd->name);
            break;
        case CMD_SEND:
            c = find(cmd->name);
            if (!c) return fail("%s: la conexión no está abierta", cmd->name);
            emit(c->name, ">", cmd->data.data, cmd->data.len);
            if (send_all(c, &cmd->data) != 0) return -1;
            break;
        case CMD_RECV:
            c = find(cmd->name);
            if (!c) return fail("%s: la conexión no está abierta", cmd->name);
            if (receive(c, cmd->count) != 0) return -1;
            break;
        }
    }
    for (int k = 0; k < MAX_CONNECTIONS; k++)
        if (connections[k].used) drop(&connections[k]);
    return check_alive(s);
}

/* ------------------------------------------------------------------------ */

/* Copia a stderr lo que escribió el servidor, como máximo MAX_LOG bytes. */
static void dump_log(const char *path) {
    FILE *f = fopen(path, "rb");
    if (!f) return;
    static unsigned char data[MAX_LOG];
    size_t got = fread(data, 1, sizeof data, f);
    struct stat info;
    long size = fstat(fileno(f), &info) == 0 ? (long)info.st_size : (long)got;
    fclose(f);
    fwrite(data, 1, got, stderr);
    if (got > 0 && data[got - 1] != '\n') fputc('\n', stderr);
    if (size > MAX_LOG) fprintf(stderr, "[registro del servidor truncado: se omitieron %ld bytes]\n", size - MAX_LOG);
    fflush(stderr);
}

static void remove_tree(const char *path) {
    struct stat info;
    if (lstat(path, &info) != 0) return;
    if (S_ISDIR(info.st_mode)) {
        DIR *dir = opendir(path);
        if (dir) {
            struct dirent *entry;
            while ((entry = readdir(dir)) != NULL) {
                if (strcmp(entry->d_name, ".") == 0 || strcmp(entry->d_name, "..") == 0) continue;
                size_t len = strlen(path) + strlen(entry->d_name) + 2;
                char *child = malloc(len);
                if (!child) continue;
                snprintf(child, len, "%s/%s", path, entry->d_name);
                remove_tree(child);
                free(child);
            }
            closedir(dir);
        }
        rmdir(path);
    } else {
        unlink(path);
    }
}

static void interrupted(int sig) {
    if (server_group > 0) kill(-server_group, SIGKILL);
    _exit(128 + sig);
}

int main(int argc, char **argv) {
    if (argc < 2) {
        fputs("error: uso: harness <comando del servidor> [argumentos...]\n", stderr);
        return 2;
    }
    signal(SIGPIPE, SIG_IGN);
    buffer script = {0};
    append(&script, "", 0);
    unsigned char chunk[READ_CHUNK];
    size_t n;
    while ((n = fread(chunk, 1, sizeof chunk, stdin)) > 0) append(&script, chunk, n);
    command *commands = NULL;
    size_t count = 0;
    if (parse(&script, &commands, &count) != 0) {
        fprintf(stderr, "error: %s\n", failure_message);
        return 1;
    }
    const char *tmp = getenv("TMPDIR");
    if (!tmp || !*tmp) tmp = "/tmp";
    char root[3072];
    if (strlen(tmp) > 2048) tmp = "/tmp";
    snprintf(root, sizeof root, "%s/shipcode-http.XXXXXX", tmp);
    server_t s;
    memset(&s, 0, sizeof s);
    s.argv = argv + 1;
    s.argc = argc - 1;
    if (!mkdtemp(root)) {
        fputs("error: no se pudo crear el directorio temporal\n", stderr);
        return 1;
    }
    snprintf(s.directory, sizeof s.directory, "%s/www", root);
    snprintf(s.log, sizeof s.log, "%s/server.log", root);
    if (mkdir(s.directory, 0755) != 0) {
        remove_tree(root);
        fputs("error: no se pudo crear el directorio temporal\n", stderr);
        return 1;
    }
    struct sigaction action;
    memset(&action, 0, sizeof action);
    action.sa_handler = interrupted;
    sigemptyset(&action.sa_mask);
    sigaction(SIGINT, &action, NULL);
    sigaction(SIGTERM, &action, NULL);
    sigaction(SIGHUP, &action, NULL);
    setvbuf(stdout, NULL, _IOFBF, 65536);

    char errors[2][sizeof failure_message];
    int nerrors = 0;
    if (run(commands, count, &s) != 0) {
        snprintf(errors[nerrors++], sizeof errors[0], "%s", failure_message);
        if (s.pid != 0 && check_alive(&s) != 0) snprintf(errors[nerrors++], sizeof errors[0], "%s", failure_message);
    }
    fflush(stdout);
    server_kill(&s);
    dump_log(s.log);
    for (int k = 0; k < nerrors; k++) fprintf(stderr, "error: %s\n", errors[k]);
    int status = nerrors > 0 ? 1 : 0;
    for (int k = 0; k < MAX_CONNECTIONS; k++)
        if (connections[k].used) drop(&connections[k]);
    remove_tree(root);
    return status;
}
