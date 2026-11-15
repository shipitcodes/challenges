// Cliente de pruebas de Shipcode para el proyecto redis. No lo modifiques:
// las pruebas dependen de él. Es infraestructura de pruebas, no parte de tu
// solución.
//
// Uso: client <directorio-de-trabajo> <registro-de-puertos> <comando del servidor...>
//
// Lee un escenario por stdin, arranca tu servidor con
// --port <libre> --dir <trabajo>/data --dbfilename dump.rdb, abre las
// conexiones que pide el escenario y escribe en stdout la transcripción de lo
// que cada conexión envió (NOMBRE>) y recibió (NOMBRE<). El formato del
// escenario y de la transcripción está en el README y en la guía de la etapa 1.
// Los tres tracks (Go, Rust, Python) traen un cliente equivalente.
package main

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"math/rand"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"time"
)

const (
	replyTimeout   = 3000 * time.Millisecond
	startupTimeout = 10 * time.Second
	maxLine        = 64 * 1024
	firstPort      = 20000
	portCount      = 10000
	staleLock      = 2 * time.Minute
)

// failure termina con un mensaje en stderr y el código indicado.
type failure struct {
	code    int
	message string
}

func fail(code int, format string, args ...any) {
	panic(failure{code, fmt.Sprintf(format, args...)})
}

// ---------------------------------------------------------------- escenario

type step struct {
	line   int
	kind   string // command, send, raw, read, range, connect, close, sleep, restart
	names  []string
	words  [][]byte
	text   []byte // texto que se repite en la transcripción
	count  int
	low    int64
	high   int64
	millis int
}

func isSpace(b byte) bool { return b == ' ' || b == '\t' }

func trim(line []byte) []byte {
	start, end := 0, len(line)
	for start < end && isSpace(line[start]) {
		start++
	}
	for end > start && isSpace(line[end-1]) {
		end--
	}
	return line[start:end]
}

// splitWords separa palabras simples y "entre comillas" con escapes
// \\ \" \r \n \t \xHH. Devuelve también dónde empieza cada palabra.
func splitWords(lineNo int, text []byte) ([][]byte, []int) {
	var words [][]byte
	var starts []int
	i := 0
	for {
		for i < len(text) && isSpace(text[i]) {
			i++
		}
		if i >= len(text) {
			return words, starts
		}
		starts = append(starts, i)
		if text[i] != '"' {
			j := i
			for j < len(text) && !isSpace(text[j]) {
				j++
			}
			words = append(words, append([]byte(nil), text[i:j]...))
			i = j
			continue
		}
		var word []byte
		j := i + 1
		closed := false
		for j < len(text) {
			c := text[j]
			if c == '"' {
				closed = true
				j++
				break
			}
			if c != '\\' {
				word = append(word, c)
				j++
				continue
			}
			if j+1 >= len(text) {
				break
			}
			switch text[j+1] {
			case '\\':
				word = append(word, '\\')
			case '"':
				word = append(word, '"')
			case 'r':
				word = append(word, '\r')
			case 'n':
				word = append(word, '\n')
			case 't':
				word = append(word, '\t')
			case 'x':
				if j+3 >= len(text) {
					fail(2, "error: escenario, línea %d: escape \\x incompleto / incomplete \\x escape", lineNo)
				}
				value, err := strconv.ParseUint(string(text[j+2:j+4]), 16, 8)
				if err != nil {
					fail(2, "error: escenario, línea %d: escape \\x inválido / invalid \\x escape", lineNo)
				}
				word = append(word, byte(value))
				j += 2
			default:
				fail(2, "error: escenario, línea %d: escape desconocido \\%c / unknown escape", lineNo, text[j+1])
			}
			j += 2
		}
		if !closed {
			fail(2, "error: escenario, línea %d: falta cerrar las comillas / unterminated quote", lineNo)
		}
		if j < len(text) && !isSpace(text[j]) {
			fail(2, "error: escenario, línea %d: falta un espacio después de las comillas / missing space after quote", lineNo)
		}
		words = append(words, word)
		i = j
	}
}

func validName(name []byte) bool {
	if len(name) == 0 || len(name) > 16 {
		return false
	}
	for _, c := range name {
		if !(c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9') {
			return false
		}
	}
	return true
}

func parseNumber(lineNo int, word []byte, low, high int64) int64 {
	value, err := strconv.ParseInt(string(word), 10, 64)
	if err != nil || value < low || value > high {
		fail(2, "error: escenario, línea %d: número inválido %q / invalid number", lineNo, word)
	}
	return value
}

func parseScenario(input []byte) []step {
	var steps []step
	for index, raw := range bytes.Split(input, []byte("\n")) {
		lineNo := index + 1
		raw = bytes.TrimSuffix(raw, []byte("\r"))
		line := trim(raw)
		if len(line) == 0 || line[0] == '#' {
			continue
		}
		words, starts := splitWords(lineNo, line)
		rest := func(from int) []byte { return line[starts[from]:] }
		first := words[0]
		s := step{line: lineNo}
		if first[len(first)-1] == ':' && line[0] != '"' {
			name := first[:len(first)-1]
			if !validName(name) {
				fail(2, "error: escenario, línea %d: nombre de conexión inválido / invalid connection name", lineNo)
			}
			if len(words) < 2 {
				fail(2, "error: escenario, línea %d: falta el comando / missing command", lineNo)
			}
			s.kind, s.names, s.words, s.text = "command", []string{string(name)}, words[1:], rest(1)
			steps = append(steps, s)
			continue
		}
		keyword := string(first)
		needName := func(at int) string {
			if len(words) <= at || !validName(words[at]) {
				fail(2, "error: escenario, línea %d: %s necesita un nombre de conexión / needs a connection name", lineNo, keyword)
			}
			return string(words[at])
		}
		switch keyword {
		case "send":
			s.kind, s.names = "send", []string{needName(1)}
			if len(words) < 3 {
				fail(2, "error: escenario, línea %d: falta el comando / missing command", lineNo)
			}
			s.words, s.text = words[2:], rest(2)
		case "raw":
			s.kind, s.names = "raw", []string{needName(1)}
			if len(words) != 3 || line[starts[2]] != '"' {
				fail(2, "error: escenario, línea %d: raw necesita una sola cadena entre comillas / needs one quoted string", lineNo)
			}
			s.words, s.text = words[2:], rest(2)
		case "read":
			s.kind, s.names, s.count = "read", []string{needName(1)}, 1
			if len(words) > 3 {
				fail(2, "error: escenario, línea %d: read NOMBRE [N]", lineNo)
			}
			if len(words) == 3 {
				s.count = int(parseNumber(lineNo, words[2], 1, 1000))
			}
		case "range":
			s.kind, s.names = "range", []string{needName(1)}
			if len(words) < 5 {
				fail(2, "error: escenario, línea %d: range NOMBRE MIN MAX COMANDO...", lineNo)
			}
			s.low = parseNumber(lineNo, words[2], -1<<62, 1<<62)
			s.high = parseNumber(lineNo, words[3], s.low, 1<<62)
			s.words, s.text = words[4:], rest(4)
		case "connect", "close":
			s.kind, s.text = keyword, line
			if len(words) < 2 {
				fail(2, "error: escenario, línea %d: %s necesita al menos un nombre / needs a name", lineNo, keyword)
			}
			for at := 1; at < len(words); at++ {
				s.names = append(s.names, needName(at))
			}
		case "sleep":
			if len(words) != 2 {
				fail(2, "error: escenario, línea %d: sleep MILISEGUNDOS", lineNo)
			}
			s.kind, s.text, s.millis = "sleep", line, int(parseNumber(lineNo, words[1], 0, 60000))
		case "restart":
			s.kind, s.text = "restart", line
			if (len(words)-1)%2 != 0 {
				fail(2, "error: escenario, línea %d: restart [--opción valor]...", lineNo)
			}
			for at := 1; at < len(words); at += 2 {
				if !bytes.HasPrefix(words[at], []byte("--")) || string(words[at]) == "--port" {
					fail(2, "error: escenario, línea %d: opción de restart inválida / invalid restart option", lineNo)
				}
			}
			s.words = words[1:]
		default:
			fail(2, "error: escenario, línea %d: instrucción desconocida %q / unknown instruction", lineNo, first)
		}
		steps = append(steps, s)
	}
	return steps
}

// -------------------------------------------------------------------- RESP

func encodeCommand(words [][]byte) []byte {
	var out bytes.Buffer
	fmt.Fprintf(&out, "*%d\r\n", len(words))
	for _, word := range words {
		fmt.Fprintf(&out, "$%d\r\n", len(word))
		out.Write(word)
		out.WriteString("\r\n")
	}
	return out.Bytes()
}

const (
	incomplete = -1
	invalid    = -2
)

func parseLength(line []byte) (int64, bool) {
	if len(line) == 0 || len(line) > 20 {
		return 0, false
	}
	digits := line
	if digits[0] == '-' {
		digits = digits[1:]
	}
	if len(digits) == 0 {
		return 0, false
	}
	for _, c := range digits {
		if c < '0' || c > '9' {
			return 0, false
		}
	}
	value, err := strconv.ParseInt(string(line), 10, 64)
	return value, err == nil && value >= -1
}

// replyEnd devuelve dónde termina la respuesta que empieza en pos, o
// incomplete/invalid. Solo delimita respuestas; no las interpreta.
func replyEnd(buf []byte, pos int) int {
	if pos >= len(buf) {
		return incomplete
	}
	newline := bytes.Index(buf[pos:], []byte("\r\n"))
	if newline < 0 {
		if len(buf)-pos > maxLine {
			return invalid
		}
		return incomplete
	}
	lineEnd := pos + newline
	line := buf[pos+1 : lineEnd]
	next := lineEnd + 2
	switch buf[pos] {
	case '+', '-', ':':
		return next
	case '$':
		size, ok := parseLength(line)
		if !ok {
			return invalid
		}
		if size == -1 {
			return next
		}
		if int64(len(buf)-next) < size+2 {
			return incomplete
		}
		end := next + int(size)
		if buf[end] != '\r' || buf[end+1] != '\n' {
			return invalid
		}
		return end + 2
	case '*':
		count, ok := parseLength(line)
		if !ok {
			return invalid
		}
		for i := int64(0); i < count; i++ {
			next = replyEnd(buf, next)
			if next < 0 {
				return next
			}
		}
		return next
	}
	return invalid
}

// escape muestra bytes exactos: ASCII imprimible tal cual, \\ \r \n \t y \xHH.
func escape(data []byte) string {
	var out bytes.Buffer
	for _, b := range data {
		switch {
		case b == '\\':
			out.WriteString(`\\`)
		case b == '\r':
			out.WriteString(`\r`)
		case b == '\n':
			out.WriteString(`\n`)
		case b == '\t':
			out.WriteString(`\t`)
		case b >= 0x20 && b <= 0x7e:
			out.WriteByte(b)
		default:
			fmt.Fprintf(&out, `\x%02x`, b)
		}
	}
	return out.String()
}

// integerReply reconoce una respuesta :N\r\n y devuelve N.
func integerReply(reply []byte) (int64, bool) {
	if len(reply) < 4 || reply[0] != ':' {
		return 0, false
	}
	digits := reply[1 : len(reply)-2]
	if digits[0] == '-' {
		digits = digits[1:]
	}
	if len(digits) == 0 {
		return 0, false
	}
	for _, c := range digits {
		if c < '0' || c > '9' {
			return 0, false
		}
	}
	value, err := strconv.ParseInt(string(reply[1:len(reply)-2]), 10, 64)
	return value, err == nil
}

// --------------------------------------------------------------- servidor

type server struct {
	command []string
	work    string
	ports   string
	lock    string
	options [][2]string
	cmd     *exec.Cmd
	done    chan struct{}
	status  string
	port    int
	starts  int
}

// claimPort reserva un puerto libre de 127.0.0.1 entre 20000 y 29999, fuera
// del rango efímero. Un archivo por puerto en el registro evita que dos
// pruebas en paralelo usen el mismo puerto.
func (s *server) claimPort() {
	if err := os.MkdirAll(s.ports, 0o755); err != nil {
		fail(1, "error: harness: %v", err)
	}
	random := rand.New(rand.NewSource(time.Now().UnixNano() ^ int64(os.Getpid())<<20))
	for attempt := 0; attempt < 500; attempt++ {
		port := firstPort + random.Intn(portCount)
		lock := filepath.Join(s.ports, strconv.Itoa(port))
		file, err := os.OpenFile(lock, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o644)
		if err != nil {
			if info, statErr := os.Stat(lock); statErr == nil && time.Since(info.ModTime()) > staleLock {
				_ = os.Remove(lock)
			}
			continue
		}
		fmt.Fprintf(file, "%d\n", os.Getpid())
		file.Close()
		listener, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
		if err != nil {
			_ = os.Remove(lock)
			continue
		}
		listener.Close()
		s.port, s.lock = port, lock
		_ = os.WriteFile(filepath.Join(s.work, "server.lock"), []byte(lock+"\n"), 0o644)
		return
	}
	fail(1, "error: harness: no hay un puerto libre en 127.0.0.1 / no free port")
}

func (s *server) releasePort() {
	if s.lock != "" {
		_ = os.Remove(s.lock)
		_ = os.Remove(filepath.Join(s.work, "server.lock"))
		s.lock = ""
	}
}

func (s *server) exited() bool {
	select {
	case <-s.done:
		return true
	default:
		return false
	}
}

func (s *server) start() {
	s.starts++
	s.claimPort()
	cwd := filepath.Join(s.work, fmt.Sprintf("run-%d", s.starts))
	if err := os.MkdirAll(cwd, 0o755); err != nil {
		fail(1, "error: harness: %v", err)
	}
	args := append([]string{}, s.command[1:]...)
	args = append(args, "--port", strconv.Itoa(s.port))
	for _, option := range s.options {
		args = append(args, option[0], option[1])
	}
	cmd := exec.Command(s.command[0], args...)
	cmd.Dir = cwd
	cmd.Stdin = nil
	cmd.Stdout = os.Stderr
	cmd.Stderr = os.Stderr
	if err := cmd.Start(); err != nil {
		fail(1, "error: harness: no se pudo ejecutar el servidor / could not run the server: %v", err)
	}
	s.cmd = cmd
	s.done = make(chan struct{})
	go func(cmd *exec.Cmd, done chan struct{}) {
		err := cmd.Wait()
		var exit *exec.ExitError
		switch {
		case err == nil:
			s.status = "código 0 / exit code 0"
		case errors.As(err, &exit) && exit.ExitCode() >= 0:
			s.status = fmt.Sprintf("código %d / exit code %d", exit.ExitCode(), exit.ExitCode())
		case errors.As(err, &exit):
			s.status = "terminado por una señal / killed by a signal"
		default:
			s.status = err.Error()
		}
		close(done)
	}(cmd, s.done)
	_ = os.WriteFile(filepath.Join(s.work, "server.pid"), []byte(strconv.Itoa(cmd.Process.Pid)+"\n"), 0o644)
	deadline := time.Now().Add(startupTimeout)
	for {
		if s.exited() {
			fail(1, "error: harness: el servidor terminó antes de aceptar conexiones (%s) / the server exited before accepting connections", s.status)
		}
		probe, err := net.DialTimeout("tcp", s.address(), 200*time.Millisecond)
		if err == nil {
			probe.Close()
			return
		}
		if time.Now().After(deadline) {
			fail(1, "error: harness: el servidor no aceptó conexiones en 127.0.0.1:%d en 10 s / the server did not accept connections", s.port)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func (s *server) address() string { return fmt.Sprintf("127.0.0.1:%d", s.port) }

func (s *server) stop() {
	defer s.releasePort()
	if s.cmd == nil {
		return
	}
	if !s.exited() {
		_ = s.cmd.Process.Kill()
	}
	<-s.done
	s.cmd = nil
	_ = os.Remove(filepath.Join(s.work, "server.pid"))
}

func (s *server) setOption(name, value string) {
	for i := range s.options {
		if s.options[i][0] == name {
			s.options[i][1] = value
			return
		}
	}
	s.options = append(s.options, [2]string{name, value})
}

// -------------------------------------------------------------- conexiones

type connection struct {
	conn   net.Conn
	buffer []byte
}

type client struct {
	server *server
	conns  map[string]*connection
	out    *os.File
}

func (c *client) print(format string, args ...any) {
	fmt.Fprintf(c.out, format, args...)
}

func (c *client) open(name string) *connection {
	if existing := c.conns[name]; existing != nil {
		return existing
	}
	if c.server.exited() {
		fail(1, "error: harness: el servidor terminó inesperadamente (%s) / the server exited unexpectedly", c.server.status)
	}
	conn, err := net.DialTimeout("tcp", c.server.address(), 2*time.Second)
	if err != nil {
		fail(1, "error: harness: %s no pudo conectarse al servidor / could not connect: %v", name, err)
	}
	created := &connection{conn: conn}
	c.conns[name] = created
	return created
}

func (c *client) drop(name string) {
	if existing := c.conns[name]; existing != nil {
		existing.conn.Close()
		delete(c.conns, name)
	}
}

func (c *client) send(name string, data []byte) bool {
	connection := c.open(name)
	if _, err := connection.conn.Write(data); err != nil {
		c.print("%s< (closed)\n", name)
		c.drop(name)
		return false
	}
	return true
}

// receive lee una respuesta completa. Devuelve nil si la conexión se cerró.
func (c *client) receive(name string) []byte {
	connection := c.open(name)
	deadline := time.Now().Add(replyTimeout)
	chunk := make([]byte, 64*1024)
	for {
		end := replyEnd(connection.buffer, 0)
		if end >= 0 {
			reply := connection.buffer[:end]
			connection.buffer = append([]byte(nil), connection.buffer[end:]...)
			return reply
		}
		if end == invalid {
			c.print("%s< %s (invalid reply)\n", name, escape(connection.buffer))
			fail(1, "error: harness: %s recibió bytes que no son una respuesta RESP / received bytes that are not a RESP reply", name)
		}
		_ = connection.conn.SetReadDeadline(deadline)
		n, err := connection.conn.Read(chunk)
		connection.buffer = append(connection.buffer, chunk[:n]...)
		if err == nil {
			continue
		}
		var timeout net.Error
		if errors.As(err, &timeout) && timeout.Timeout() {
			if len(connection.buffer) > 0 {
				c.print("%s< %s (timeout)\n", name, escape(connection.buffer))
			} else {
				c.print("%s< (timeout)\n", name)
			}
			fail(1, "error: harness: %s no recibió una respuesta completa en %d ms / no complete reply within %d ms", name, replyTimeout.Milliseconds(), replyTimeout.Milliseconds())
		}
		if replyEnd(connection.buffer, 0) >= 0 {
			continue
		}
		if len(connection.buffer) > 0 {
			c.print("%s< %s (closed)\n", name, escape(connection.buffer))
		} else {
			c.print("%s< (closed)\n", name)
		}
		c.drop(name)
		return nil
	}
}

func (c *client) run(s step) {
	switch s.kind {
	case "command", "send", "raw", "range":
		name := s.names[0]
		c.print("%s> %s\n", name, s.text)
		data := s.words[0]
		if s.kind != "raw" {
			data = encodeCommand(s.words)
		}
		if !c.send(name, data) || s.kind == "send" || s.kind == "raw" {
			return
		}
		reply := c.receive(name)
		if reply == nil {
			return
		}
		if s.kind == "range" {
			if value, ok := integerReply(reply); ok && value >= s.low && value <= s.high {
				c.print("%s< (integer in %d..%d)\n", name, s.low, s.high)
				return
			}
		}
		c.print("%s< %s\n", name, escape(reply))
	case "read":
		for i := 0; i < s.count; i++ {
			reply := c.receive(s.names[0])
			if reply == nil {
				return
			}
			c.print("%s< %s\n", s.names[0], escape(reply))
		}
	case "connect":
		c.print("-- %s\n", s.text)
		for _, name := range s.names {
			c.open(name)
		}
	case "close":
		c.print("-- %s\n", s.text)
		for _, name := range s.names {
			c.drop(name)
		}
	case "sleep":
		c.print("-- %s\n", s.text)
		time.Sleep(time.Duration(s.millis) * time.Millisecond)
	case "restart":
		c.print("-- %s\n", s.text)
		for name := range c.conns {
			c.drop(name)
		}
		if c.server.exited() {
			fail(1, "error: harness: el servidor terminó inesperadamente (%s) / the server exited unexpectedly", c.server.status)
		}
		c.server.stop()
		for at := 0; at < len(s.words); at += 2 {
			c.server.setOption(string(s.words[at]), string(s.words[at+1]))
		}
		c.server.start()
	}
}

func main() {
	srv := &server{}
	defer func() {
		if recovered := recover(); recovered != nil {
			srv.stop()
			if f, ok := recovered.(failure); ok {
				fmt.Fprintln(os.Stderr, f.message)
				os.Exit(f.code)
			}
			panic(recovered)
		}
	}()
	if len(os.Args) < 4 {
		fail(2, "error: uso / usage: client <directorio-de-trabajo> <registro-de-puertos> <comando del servidor...>")
	}
	input, err := io.ReadAll(os.Stdin)
	if err != nil {
		fail(2, "error: harness: no se pudo leer el escenario / could not read the scenario: %v", err)
	}
	steps := parseScenario(input)
	srv.work = os.Args[1]
	srv.ports = os.Args[2]
	srv.command = os.Args[3:]
	data := filepath.Join(srv.work, "data")
	if err := os.MkdirAll(data, 0o755); err != nil {
		fail(1, "error: harness: %v", err)
	}
	srv.options = [][2]string{{"--dir", data}, {"--dbfilename", "dump.rdb"}}
	srv.start()
	c := &client{server: srv, conns: map[string]*connection{}, out: os.Stdout}
	for _, s := range steps {
		c.run(s)
	}
	for name := range c.conns {
		c.drop(name)
	}
	// Margen para detectar un servidor que termina al cerrarse los clientes.
	time.Sleep(50 * time.Millisecond)
	if srv.exited() {
		fail(1, "error: harness: el servidor terminó inesperadamente (%s) / the server exited unexpectedly", srv.status)
	}
	srv.stop()
}
