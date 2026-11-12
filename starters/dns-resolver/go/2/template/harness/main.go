// Arnés de pruebas de Shipcode para dns-resolver. No lo modifiques.
//
// Uso: .shipcode/harness PROGRAMA [ARGUMENTOS...] < escenario.txt
//
// El escenario llega por stdin. Las líneas que empiezan con `@` describen
// servidores DNS falsos; las que empiezan con `#` son comentarios; todas las
// demás se reenvían a tu programa por su stdin.
//
//	@server IP        declara un servidor falso con esa dirección IPv4
//	@query HEX        regla del último servidor: aplica a un datagrama cuyos
//	                  bytes, a partir del tercero, son exactamente HEX
//	@reply HEX        datagrama que responde la regla; sus dos primeros bytes
//	                  se sustituyen por los dos primeros bytes de la consulta
//	@reply-raw HEX    datagrama que responde la regla, sin cambios
//
// Cada servidor escucha en 127.0.0.1 con un puerto UDP libre. Antes de las
// líneas del escenario, tu programa recibe una línea `route IP 127.0.0.1:PUERTO`
// por servidor, en el orden en que se declararon. Si un servidor tiene varias
// reglas con el mismo HEX, la primera responde a la primera consulta, la
// segunda a la segunda, y la última sigue respondiendo después. Una regla sin
// `@reply` no responde. Un datagrama sin regla se ignora y se informa en stderr.
//
// El arnés sale con el código de tu programa. Si tu programa no termina en
// 10 segundos, lo detiene y sale con 1. Con DNS_HARNESS_TRACE=1 informa en
// stderr cada datagrama recibido.
package main

import (
	"bytes"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unicode/utf8"
)

const deadline = 10 * time.Second

type reply struct {
	raw  bool
	data []byte
}

type rule struct {
	query   []byte
	replies []reply
}

type server struct {
	ip    string
	rules []*rule
}

var stderrMu sync.Mutex

func logf(format string, args ...any) {
	stderrMu.Lock()
	defer stderrMu.Unlock()
	fmt.Fprintf(os.Stderr, format, args...)
}

func fail(code int, format string, args ...any) {
	logf("error: harness: "+format+"\n", args...)
	os.Exit(code)
}

func parseHex(text string, number int) []byte {
	if len(text)%2 != 0 {
		fail(2, "línea %d: hexadecimal inválido", number)
	}
	data, err := hex.DecodeString(text)
	if err != nil {
		fail(2, "línea %d: hexadecimal inválido", number)
	}
	return data
}

func validIP(text string) bool {
	parts := strings.Split(text, ".")
	if len(parts) != 4 {
		return false
	}
	for _, p := range parts {
		if p == "" || len(p) > 3 {
			return false
		}
		for _, c := range p {
			if c < '0' || c > '9' {
				return false
			}
		}
		if n, _ := strconv.Atoi(p); n > 255 {
			return false
		}
	}
	return true
}

func parseScenario(text string) ([]*server, []string) {
	var servers []*server
	var forwarded []string
	lines := strings.Split(text, "\n")
	if len(lines) > 0 && lines[len(lines)-1] == "" {
		lines = lines[:len(lines)-1]
	}
	for i, line := range lines {
		number := i + 1
		if strings.HasPrefix(line, "#") {
			continue
		}
		if !strings.HasPrefix(line, "@") {
			forwarded = append(forwarded, line)
			continue
		}
		parts := strings.Fields(line)
		directive, args := parts[0], parts[1:]
		if len(args) != 1 {
			fail(2, "línea %d: %s necesita un argumento", number, directive)
		}
		switch directive {
		case "@server":
			if !validIP(args[0]) {
				fail(2, "línea %d: dirección IPv4 inválida: %s", number, args[0])
			}
			for _, s := range servers {
				if s.ip == args[0] {
					fail(2, "línea %d: servidor repetido: %s", number, args[0])
				}
			}
			servers = append(servers, &server{ip: args[0]})
		case "@query":
			if len(servers) == 0 {
				fail(2, "línea %d: @query antes de @server", number)
			}
			s := servers[len(servers)-1]
			s.rules = append(s.rules, &rule{query: parseHex(args[0], number)})
		case "@reply", "@reply-raw":
			if len(servers) == 0 || len(servers[len(servers)-1].rules) == 0 {
				fail(2, "línea %d: %s antes de @query", number, directive)
			}
			data := parseHex(args[0], number)
			if directive == "@reply" && len(data) < 2 {
				fail(2, "línea %d: @reply necesita al menos 2 bytes", number)
			}
			s := servers[len(servers)-1]
			r := s.rules[len(s.rules)-1]
			r.replies = append(r.replies, reply{raw: directive == "@reply-raw", data: data})
		default:
			fail(2, "línea %d: directiva desconocida: %s", number, directive)
		}
	}
	return servers, forwarded
}

func serve(conn net.PacketConn, s *server, trace bool) {
	used := map[string]int{}
	buf := make([]byte, 65535)
	for {
		n, peer, err := conn.ReadFrom(buf)
		if err != nil {
			return
		}
		data := append([]byte(nil), buf[:n]...)
		var matching []int
		if len(data) >= 2 {
			for i, r := range s.rules {
				if bytes.Equal(r.query, data[2:]) {
					matching = append(matching, i)
				}
			}
		}
		if len(matching) == 0 {
			logf("harness: %s ignoró una consulta inesperada: %x\n", s.ip, data)
			continue
		}
		key := string(data[2:])
		seen := used[key]
		used[key] = seen + 1
		index := matching[min(seen, len(matching)-1)]
		r := s.rules[index]
		if trace {
			logf("harness: %s recibió %x -> regla %d, %d respuesta(s)\n", s.ip, data, index+1, len(r.replies))
		}
		for _, rep := range r.replies {
			packet := append([]byte(nil), rep.data...)
			if !rep.raw {
				copy(packet[:2], data[:2])
			}
			conn.WriteTo(packet, peer)
		}
	}
}

func main() {
	if len(os.Args) < 2 {
		fail(2, "uso: .shipcode/harness PROGRAMA [ARGUMENTOS...]")
	}
	input, err := io.ReadAll(os.Stdin)
	if err != nil {
		fail(2, "no se pudo leer el escenario: %v", err)
	}
	if !utf8.Valid(input) {
		fail(2, "el escenario no es UTF-8")
	}
	servers, forwarded := parseScenario(string(input))
	trace := os.Getenv("DNS_HARNESS_TRACE") != "" && os.Getenv("DNS_HARNESS_TRACE") != "0"
	var routes []string
	for _, s := range servers {
		conn, err := net.ListenPacket("udp4", "127.0.0.1:0")
		if err != nil {
			fail(1, "no se pudo abrir un puerto UDP en 127.0.0.1: %v", err)
		}
		port := conn.LocalAddr().(*net.UDPAddr).Port
		routes = append(routes, fmt.Sprintf("route %s 127.0.0.1:%d", s.ip, port))
		go serve(conn, s, trace)
	}
	var stdin strings.Builder
	for _, line := range append(routes, forwarded...) {
		stdin.WriteString(line + "\n")
	}
	cmd := exec.Command(os.Args[1], os.Args[2:]...)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	pipe, err := cmd.StdinPipe()
	if err != nil {
		fail(1, "no se pudo preparar la entrada: %v", err)
	}
	if err := cmd.Start(); err != nil {
		fail(1, "no se pudo iniciar %s: %v", os.Args[1], err)
	}
	go func() {
		io.WriteString(pipe, stdin.String())
		pipe.Close()
	}()
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	select {
	case err := <-done:
		var exit *exec.ExitError
		if errors.As(err, &exit) {
			if ws, ok := exit.Sys().(syscall.WaitStatus); ok && ws.Signaled() {
				fail(1, "tu programa terminó por la señal %d", int(ws.Signal()))
			}
			os.Exit(exit.ExitCode())
		}
		if err != nil {
			fail(1, "no se pudo esperar a tu programa: %v", err)
		}
		os.Exit(0)
	case <-time.After(deadline):
		cmd.Process.Kill()
		<-done
		fail(1, "tu programa no terminó en %d segundos", int(deadline.Seconds()))
	}
}
