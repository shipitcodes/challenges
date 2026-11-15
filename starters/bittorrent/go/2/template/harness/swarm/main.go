// Ayudante del enjambre de pruebas de Shipcode: un tracker HTTP y pares TCP
// que siguen un guion de bytes. Lo invoca harness/swarm.sh; no lo modifiques,
// las pruebas dependen de su comportamiento exacto.
//
// No conoce BitTorrent: solo compara los bytes que recibe con los del guion y
// envía los bytes que el guion indica. El formato del guion está en el README.
package main

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"os/signal"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	expectTimeout = 10 * time.Second
	waitTimeout   = 10 * time.Second
	stopGrace     = 2 * time.Second
	maxHeader     = 64 * 1024
	shownExtra    = 32
)

var nameRe = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*$`)

// part es un fragmento de bytes del guion: literal o el puerto de una escucha.
type part struct {
	literal []byte
	portOf  string
}

type step struct {
	line   int
	kind   string
	parts  []part
	data   []byte
	groups []int
	path   string
	offset int64
	length int64
	ms     int
	event  string
}

type reply struct {
	line   int
	status int
	parts  []part
	body   []byte
}

type listener struct {
	kind    string
	name    string
	line    int
	replies []reply
	scripts [][]step
	ln      net.Listener
	port    int

	mu       sync.Mutex
	requests [][]string
	statuses []string
	accepted int
	extra    []string
	conns    []net.Conn
}

type swarm struct {
	listeners []*listener
	byName    map[string]*listener
	stopping  chan struct{}
	stopOnce  sync.Once
	wg        sync.WaitGroup
	marksMu   sync.Mutex
	marks     map[string]chan struct{}
}

func fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, "error: swarm: "+format+"\n", args...)
	os.Exit(2)
}

func main() {
	if len(os.Args) == 4 && os.Args[1] == "serve" {
		serve(os.Args[2], os.Args[3])
		return
	}
	if len(os.Args) == 4 && os.Args[1] == "cmp" {
		compareFiles(os.Args[2], os.Args[3])
		return
	}
	fail("uso: swarm-helper serve CONFIG DIR | swarm-helper cmp ESPERADO OBTENIDO")
}

// ---------------------------------------------------------------- guion

func tokenize(text string, line int) []string {
	var tokens []string
	i := 0
	for i < len(text) {
		c := text[i]
		if c == ' ' || c == '\t' || c == '\r' {
			i++
			continue
		}
		if c == '#' {
			break
		}
		if c == '"' {
			end := strings.IndexByte(text[i+1:], '"')
			if end < 0 {
				fail("línea %d: falta cerrar las comillas", line)
			}
			tokens = append(tokens, text[i:i+end+2])
			i += end + 2
			continue
		}
		start := i
		for i < len(text) && text[i] != ' ' && text[i] != '\t' && text[i] != '\r' {
			i++
		}
		tokens = append(tokens, text[start:i])
	}
	return tokens
}

func parseBytes(tokens []string, line int) []part {
	var parts []part
	for _, token := range tokens {
		switch {
		case strings.HasPrefix(token, `"`):
			text := token[1 : len(token)-1]
			for _, r := range []byte(text) {
				if r < 0x20 || r > 0x7e {
					fail("línea %d: el texto entre comillas solo admite ASCII imprimible", line)
				}
			}
			parts = append(parts, part{literal: []byte(text)})
		case strings.HasPrefix(token, "{port:") && strings.HasSuffix(token, "}"):
			parts = append(parts, part{portOf: token[6 : len(token)-1]})
		default:
			if len(token)%2 != 0 {
				fail("línea %d: \"%s\" no es hexadecimal de bytes completos", line, token)
			}
			data := make([]byte, len(token)/2)
			for i := range data {
				value, err := strconv.ParseUint(token[2*i:2*i+2], 16, 8)
				if err != nil {
					fail("línea %d: \"%s\" no es hexadecimal", line, token)
				}
				data[i] = byte(value)
			}
			parts = append(parts, part{literal: data})
		}
	}
	return parts
}

func number(token string, line int) int64 {
	value, err := strconv.ParseInt(token, 10, 64)
	if err != nil || token[0] < '0' || token[0] > '9' {
		fail("línea %d: \"%s\" no es un número válido", line, token)
	}
	return value
}

func parseConfig(path string) *swarm {
	source, err := os.ReadFile(path)
	if err != nil {
		fail("no se pudo leer %s", path)
	}
	s := &swarm{byName: map[string]*listener{}, stopping: make(chan struct{}), marks: map[string]chan struct{}{}}
	var current *listener
	for index, text := range strings.Split(string(source), "\n") {
		line := index + 1
		tokens := tokenize(text, line)
		if len(tokens) == 0 {
			continue
		}
		keyword, args := tokens[0], tokens[1:]
		switch keyword {
		case "http", "tcp", "closed":
			if len(args) != 1 || !nameRe.MatchString(args[0]) {
				fail("línea %d: uso: %s NOMBRE", line, keyword)
			}
			if s.byName[args[0]] != nil {
				fail("línea %d: el nombre %s está repetido", line, args[0])
			}
			current = &listener{kind: keyword, name: args[0], line: line}
			if keyword == "tcp" {
				current.scripts = [][]step{{}}
			}
			s.listeners = append(s.listeners, current)
			s.byName[args[0]] = current
			continue
		}
		if current == nil {
			fail("línea %d: declara antes una escucha (http, tcp o closed)", line)
		}
		if current.kind == "http" {
			if keyword != "reply" || len(args) < 1 {
				fail("línea %d: una escucha http solo admite: reply ESTADO BYTES...", line)
			}
			status := number(args[0], line)
			if status < 100 || status > 599 {
				fail("línea %d: estado HTTP inválido", line)
			}
			current.replies = append(current.replies, reply{line: line, status: int(status), parts: parseBytes(args[1:], line)})
			continue
		}
		if current.kind == "closed" {
			fail("línea %d: una escucha closed no admite instrucciones", line)
		}
		st := step{line: line, kind: keyword}
		switch keyword {
		case "expect", "send":
			if len(args) == 0 {
				fail("línea %d: %s necesita bytes", line, keyword)
			}
			st.parts = parseBytes(args, line)
		case "send-file":
			if len(args) != 3 {
				fail("línea %d: uso: send-file RUTA DESPLAZAMIENTO LONGITUD", line)
			}
			st.path, st.offset, st.length = args[0], number(args[1], line), number(args[2], line)
		case "sleep", "quiet":
			if len(args) != 1 {
				fail("línea %d: uso: %s MILISEGUNDOS", line, keyword)
			}
			st.ms = int(number(args[0], line))
		case "mark", "wait":
			if len(args) != 1 || !nameRe.MatchString(args[0]) {
				fail("línea %d: uso: %s EVENTO", line, keyword)
			}
			st.event = args[0]
		case "close":
			if len(args) != 0 {
				fail("línea %d: close no admite argumentos", line)
			}
		case "next":
			if len(args) != 0 {
				fail("línea %d: next no admite argumentos", line)
			}
			current.scripts = append(current.scripts, []step{})
			continue
		default:
			fail("línea %d: instrucción desconocida \"%s\"", line, keyword)
		}
		last := len(current.scripts) - 1
		current.scripts[last] = append(current.scripts[last], st)
	}
	if len(s.listeners) == 0 {
		fail("el guion no declara escuchas")
	}
	return s
}

func (s *swarm) resolve(parts []part, line int) ([]byte, []int) {
	var data []byte
	var groups []int
	for _, p := range parts {
		chunk := p.literal
		if p.portOf != "" {
			target := s.byName[p.portOf]
			if target == nil {
				fail("línea %d: no existe la escucha %s", line, p.portOf)
			}
			chunk = []byte{byte(target.port >> 8), byte(target.port)}
		}
		data = append(data, chunk...)
		groups = append(groups, len(chunk))
	}
	return data, groups
}

// ---------------------------------------------------------------- servidor

func serve(configPath, dir string) {
	s := parseConfig(configPath)
	for _, l := range s.listeners {
		ln, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			fail("no se pudo escuchar en 127.0.0.1: %v", err)
		}
		l.ln = ln
		l.port = ln.Addr().(*net.TCPAddr).Port
		if l.kind == "closed" {
			ln.Close()
			l.ln = nil
		}
	}
	for _, l := range s.listeners {
		for i := range l.replies {
			l.replies[i].body, _ = s.resolve(l.replies[i].parts, l.replies[i].line)
		}
		for _, script := range l.scripts {
			for i := range script {
				if script[i].parts != nil {
					script[i].data, script[i].groups = s.resolve(script[i].parts, script[i].line)
				}
			}
		}
	}
	for _, l := range s.listeners {
		path := filepath.Join(dir, "port-"+l.name)
		if err := os.WriteFile(path, []byte(strconv.Itoa(l.port)+"\n"), 0o644); err != nil {
			fail("no se pudo escribir %s", path)
		}
	}
	signals := make(chan os.Signal, 1)
	signal.Notify(signals, syscall.SIGTERM, syscall.SIGINT)
	if err := os.WriteFile(filepath.Join(dir, "pid"), []byte(strconv.Itoa(os.Getpid())+"\n"), 0o644); err != nil {
		fail("no se pudo escribir el pid")
	}
	for _, l := range s.listeners {
		if l.ln != nil {
			go s.acceptLoop(l)
		}
	}
	fifo, err := os.OpenFile(filepath.Join(dir, "fifo"), os.O_WRONLY, 0)
	if err != nil {
		fail("no se pudo abrir el aviso de arranque")
	}
	fifo.WriteString("ready\n")
	fifo.Close()

	<-signals
	s.shutdown()
	fmt.Print(s.report())
	os.Exit(0)
}

func (s *swarm) acceptLoop(l *listener) {
	for {
		conn, err := l.ln.Accept()
		if err != nil {
			return
		}
		l.mu.Lock()
		select {
		case <-s.stopping:
			l.mu.Unlock()
			conn.Close()
			return
		default:
		}
		index := l.accepted
		l.accepted++
		l.conns = append(l.conns, conn)
		s.wg.Add(1)
		l.mu.Unlock()
		go func() {
			defer s.wg.Done()
			defer conn.Close()
			if l.kind == "http" {
				s.serveHTTP(l, conn, index)
			} else {
				s.serveTCP(l, conn, index)
			}
		}()
	}
}

func (s *swarm) shutdown() {
	s.stopOnce.Do(func() {
		for _, l := range s.listeners {
			l.mu.Lock()
			if l.ln != nil {
				l.ln.Close()
			}
			l.mu.Unlock()
		}
		done := make(chan struct{})
		go func() { s.wg.Wait(); close(done) }()
		select {
		case <-done:
			return
		case <-time.After(stopGrace):
		}
		close(s.stopping)
		for _, l := range s.listeners {
			l.mu.Lock()
			for _, c := range l.conns {
				c.Close()
			}
			l.mu.Unlock()
		}
		select {
		case <-done:
		case <-time.After(stopGrace):
		}
	})
}

func (s *swarm) stopped() bool {
	select {
	case <-s.stopping:
		return true
	default:
		return false
	}
}

// ---------------------------------------------------------------- HTTP

func (s *swarm) serveHTTP(l *listener, conn net.Conn, index int) {
	conn.SetReadDeadline(time.Now().Add(expectTimeout))
	var head []byte
	buffer := make([]byte, 4096)
	for !bytes.Contains(head, []byte("\r\n\r\n")) && len(head) < maxHeader {
		n, err := conn.Read(buffer)
		head = append(head, buffer[:n]...)
		if err != nil {
			break
		}
	}
	end := bytes.Index(head, []byte("\r\n"))
	var lines []string
	if end < 0 {
		lines = []string{fmt.Sprintf("http %s: malformed request", l.name)}
	} else {
		lines = describeRequest(l.name, string(head[:end]))
	}
	var answer reply
	if index < len(l.replies) {
		answer = l.replies[index]
	} else {
		lines[0] = strings.Replace(lines[0], "http "+l.name+": ", "http "+l.name+": unexpected request: ", 1)
		answer = reply{status: 500, body: []byte("no scripted reply")}
	}
	l.mu.Lock()
	for len(l.requests) <= index {
		l.requests = append(l.requests, nil)
	}
	l.requests[index] = lines
	l.mu.Unlock()
	header := fmt.Sprintf("HTTP/1.1 %d %s\r\nContent-Type: text/plain\r\nContent-Length: %d\r\nConnection: close\r\n\r\n",
		answer.status, reason(answer.status), len(answer.body))
	conn.Write(append([]byte(header), answer.body...))
	if tcp, ok := conn.(*net.TCPConn); ok {
		tcp.CloseWrite()
	}
	conn.SetReadDeadline(time.Now().Add(stopGrace))
	io.Copy(io.Discard, conn)
}

func reason(status int) string {
	switch status {
	case 200:
		return "OK"
	case 400:
		return "Bad Request"
	case 404:
		return "Not Found"
	case 500:
		return "Internal Server Error"
	case 503:
		return "Service Unavailable"
	}
	return "Status"
}

func describeRequest(name, requestLine string) []string {
	fields := strings.Split(requestLine, " ")
	if len(fields) != 3 {
		return []string{fmt.Sprintf("http %s: malformed request", name)}
	}
	method, target := fields[0], fields[1]
	if strings.HasPrefix(target, "http://") {
		rest := target[len("http://"):]
		if slash := strings.IndexByte(rest, '/'); slash >= 0 {
			target = rest[slash:]
		} else {
			target = "/"
		}
	}
	path, query, _ := strings.Cut(target, "?")
	lines := []string{fmt.Sprintf("http %s: %s %s", name, method, path)}
	type param struct{ name, text string }
	var params []param
	for _, piece := range strings.Split(query, "&") {
		if piece == "" {
			continue
		}
		key, value, hasValue := strings.Cut(piece, "=")
		text := canonical(percentDecode(key))
		if hasValue {
			text += "=" + canonical(percentDecode(value))
		}
		params = append(params, param{canonical(percentDecode(key)), text})
	}
	sort.SliceStable(params, func(i, j int) bool { return params[i].name < params[j].name })
	for _, p := range params {
		lines = append(lines, "  "+p.text)
	}
	return lines
}

func unhex(c byte) int {
	switch {
	case c >= '0' && c <= '9':
		return int(c - '0')
	case c >= 'a' && c <= 'f':
		return int(c-'a') + 10
	case c >= 'A' && c <= 'F':
		return int(c-'A') + 10
	}
	return -1
}

func percentDecode(text string) []byte {
	var out []byte
	for i := 0; i < len(text); i++ {
		if text[i] == '%' && i+2 < len(text) {
			high, low := unhex(text[i+1]), unhex(text[i+2])
			if high >= 0 && low >= 0 {
				out = append(out, byte(high<<4|low))
				i += 2
				continue
			}
		}
		out = append(out, text[i])
	}
	return out
}

func canonical(data []byte) string {
	var b strings.Builder
	for _, c := range data {
		if c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-' || c == '.' || c == '_' || c == '~' {
			b.WriteByte(c)
		} else {
			fmt.Fprintf(&b, "%%%02X", c)
		}
	}
	return b.String()
}

// ---------------------------------------------------------------- TCP

func grouped(data []byte, groups []int) string {
	var fields []string
	offset := 0
	for _, size := range groups {
		if offset >= len(data) {
			break
		}
		end := offset + size
		if end > len(data) {
			end = len(data)
		}
		if end > offset {
			fields = append(fields, fmt.Sprintf("%x", data[offset:end]))
		}
		offset = end
	}
	if offset < len(data) {
		fields = append(fields, fmt.Sprintf("%x", data[offset:]))
	}
	if len(fields) == 0 {
		return "nothing"
	}
	return strings.Join(fields, " ")
}

func isTimeout(err error) bool {
	var ne net.Error
	return errors.As(err, &ne) && ne.Timeout()
}

func (s *swarm) mark(event string) chan struct{} {
	s.marksMu.Lock()
	defer s.marksMu.Unlock()
	ch := s.marks[event]
	if ch == nil {
		ch = make(chan struct{})
		s.marks[event] = ch
	}
	return ch
}

func (s *swarm) serveTCP(l *listener, conn net.Conn, index int) {
	if index >= len(l.scripts) {
		l.mu.Lock()
		l.extra = append(l.extra, "unexpected connection")
		l.mu.Unlock()
		return
	}
	status := s.runScript(conn, l.scripts[index])
	l.mu.Lock()
	for len(l.statuses) <= index {
		l.statuses = append(l.statuses, "")
	}
	l.statuses[index] = status
	l.mu.Unlock()
}

func (s *swarm) runScript(conn net.Conn, script []step) string {
	interrupted := func(line int) string {
		return fmt.Sprintf("line %d: interrupted when the swarm stopped", line)
	}
	for _, st := range script {
		switch st.kind {
		case "expect":
			got := make([]byte, 0, len(st.data))
			buffer := make([]byte, len(st.data))
			var err error
			for len(got) < len(st.data) {
				conn.SetReadDeadline(time.Now().Add(expectTimeout))
				var n int
				n, err = conn.Read(buffer[:len(st.data)-len(got)])
				got = append(got, buffer[:n]...)
				if err != nil {
					break
				}
			}
			if len(got) < len(st.data) {
				if s.stopped() {
					return interrupted(st.line)
				}
				what := "connection closed by the client"
				if isTimeout(err) {
					what = "no data for 10 seconds"
				}
				return fmt.Sprintf("line %d: %s (expected %s, received %s)", st.line, what, grouped(st.data, st.groups), grouped(got, st.groups))
			}
			if !bytes.Equal(got, st.data) {
				return fmt.Sprintf("line %d: expected %s, received %s", st.line, grouped(st.data, st.groups), grouped(got, st.groups))
			}
		case "send", "send-file":
			data := st.data
			if st.kind == "send-file" {
				file, err := os.Open(st.path)
				if err != nil {
					return fmt.Sprintf("line %d: cannot read %s", st.line, st.path)
				}
				data = make([]byte, st.length)
				_, err = file.ReadAt(data, st.offset)
				file.Close()
				if err != nil {
					return fmt.Sprintf("line %d: cannot read %d bytes at %d from %s", st.line, st.length, st.offset, st.path)
				}
			}
			conn.SetWriteDeadline(time.Now().Add(expectTimeout))
			if _, err := conn.Write(data); err != nil {
				if s.stopped() {
					return interrupted(st.line)
				}
				return fmt.Sprintf("line %d: could not send (connection closed by the client)", st.line)
			}
		case "sleep":
			select {
			case <-time.After(time.Duration(st.ms) * time.Millisecond):
			case <-s.stopping:
				return interrupted(st.line)
			}
		case "quiet":
			conn.SetReadDeadline(time.Now().Add(time.Duration(st.ms) * time.Millisecond))
			buffer := make([]byte, shownExtra)
			n, err := conn.Read(buffer)
			if n > 0 {
				return fmt.Sprintf("line %d: expected silence, received %x", st.line, buffer[:n])
			}
			if err != nil && !isTimeout(err) {
				if s.stopped() {
					return interrupted(st.line)
				}
				return fmt.Sprintf("line %d: connection closed by the client (expected silence)", st.line)
			}
		case "mark":
			ch := s.mark(st.event)
			s.marksMu.Lock()
			select {
			case <-ch:
			default:
				close(ch)
			}
			s.marksMu.Unlock()
		case "wait":
			select {
			case <-s.mark(st.event):
			case <-time.After(waitTimeout):
				return fmt.Sprintf("line %d: timed out waiting for %s", st.line, st.event)
			case <-s.stopping:
				return interrupted(st.line)
			}
		case "close":
			conn.Close()
			return "script complete"
		}
	}
	// Fin del guion: el par sigue conectado hasta que el cliente cierre.
	conn.SetReadDeadline(time.Time{})
	reader := bufio.NewReader(conn)
	extra := make([]byte, 0, shownExtra)
	buffer := make([]byte, 4096)
	total := 0
	for {
		n, err := reader.Read(buffer)
		total += n
		if len(extra) < shownExtra {
			take := n
			if take > shownExtra-len(extra) {
				take = shownExtra - len(extra)
			}
			extra = append(extra, buffer[:take]...)
		}
		if err != nil {
			break
		}
	}
	if total > 0 {
		suffix := ""
		if total > len(extra) {
			suffix = "..."
		}
		return fmt.Sprintf("extra bytes after the script: %x%s", extra, suffix)
	}
	return "script complete"
}

// ---------------------------------------------------------------- informe

func (s *swarm) report() string {
	var b strings.Builder
	for _, l := range s.listeners {
		l.mu.Lock()
		switch l.kind {
		case "http":
			if len(l.requests) == 0 {
				fmt.Fprintf(&b, "http %s: no request\n", l.name)
			}
			for _, lines := range l.requests {
				for _, line := range lines {
					b.WriteString(line + "\n")
				}
			}
		case "tcp":
			for i := range l.scripts {
				label := "tcp " + l.name
				if len(l.scripts) > 1 {
					label += fmt.Sprintf(" #%d", i+1)
				}
				status := "no connection"
				if i < len(l.statuses) && l.statuses[i] != "" {
					status = l.statuses[i]
				} else if i < l.accepted {
					status = "interrupted when the swarm stopped"
				}
				fmt.Fprintf(&b, "%s: %s\n", label, status)
			}
			for _, extra := range l.extra {
				fmt.Fprintf(&b, "tcp %s: %s\n", l.name, extra)
			}
		}
		l.mu.Unlock()
	}
	return b.String()
}

// ---------------------------------------------------------------- cmp

func compareFiles(expectedPath, actualPath string) {
	expected, err := os.ReadFile(expectedPath)
	if err != nil {
		fail("no se pudo leer %s", expectedPath)
	}
	actual, err := os.ReadFile(actualPath)
	if err != nil {
		fmt.Printf("%s: missing\n", actualPath)
		return
	}
	limit := len(expected)
	if len(actual) < limit {
		limit = len(actual)
	}
	for i := 0; i < limit; i++ {
		if expected[i] != actual[i] {
			fmt.Printf("%s: first difference at byte %d\n", actualPath, i)
			return
		}
	}
	if len(actual) != len(expected) {
		fmt.Printf("%s: %d bytes, expected %d\n", actualPath, len(actual), len(expected))
		return
	}
	fmt.Printf("%s: identical (%d bytes)\n", actualPath, len(actual))
}
