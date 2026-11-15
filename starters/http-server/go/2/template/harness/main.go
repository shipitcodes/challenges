// Arnés de pruebas de Shipcode para http-server. No lo modifiques.
//
// Uso (desde la raíz del proyecto, después del build):
//
//	./.shipcode/harness ./.shipcode/server < escenario.txt
//
// Lee un escenario por stdin, crea un directorio temporal con los archivos del
// escenario, arranca tu servidor con `--port N --directory DIR` en un puerto
// libre de 127.0.0.1, espera a que acepte conexiones y ejecuta los comandos con
// un cliente TCP propio. Imprime en stdout una transcripción de lo enviado y lo
// recibido. Lo que tu servidor escribe en stdout y stderr se guarda en un
// archivo y, al terminar, se copia al stderr del arnés (hasta 64 KiB). El
// README documenta el lenguaje de escenarios y el formato de la transcripción.
// Los arneses de C, Go, Python y Rust se comportan exactamente igual.
package main

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"
	"time"
)

const (
	readDeadlineMs    = 5000
	writeDeadlineMs   = 5000
	startDeadlineMs   = 10000
	stopGraceMs       = 2000
	connectTimeoutMs  = 5000
	maxRepeat         = 1000000
	maxData           = 8 * 1024 * 1024
	maxSleepMs        = 10000
	maxRecv           = 16 * 1024 * 1024
	maxConnections    = 64
	maxLog            = 65536
	readChunk         = 65536
	recvEOF           = -1
	commandFile       = "file"
	commandStart      = "start"
	commandStop       = "stop"
	commandSleep      = "sleep"
	commandConnect    = "connect"
	commandClose      = "close"
	commandSend       = "send"
	commandRecv       = "recv"
	tokenWord         = 0
	tokenString       = 1
	defaultRepeatOnce = 1
)

// failure es un error del escenario o del servidor: se informa en stderr y se
// sale con 1.
type failure struct{ message string }

func (f *failure) Error() string { return f.message }

func fail(format string, args ...any) error {
	return &failure{fmt.Sprintf(format, args...)}
}

func scenarioError(line int, detail string) error {
	return fail("escenario, línea %d: %s", line, detail)
}

// ---------------------------------------------------------------------------
// Lectura del escenario

type token struct {
	kind   int
	value  []byte
	repeat int
}

type command struct {
	line  int
	name  string
	arg   []byte
	data  []byte
	count int
}

func isHex(c byte) bool {
	return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'F') || (c >= 'a' && c <= 'f')
}

func isDigit(c byte) bool { return c >= '0' && c <= '9' }

func tokenize(text []byte, line int) ([]token, error) {
	var tokens []token
	i, n := 0, len(text)
	for i < n {
		c := text[i]
		if c == ' ' || c == '\t' {
			i++
			continue
		}
		if c == '"' {
			i++
			var value []byte
			closed := false
			for i < n {
				c = text[i]
				if c == '"' {
					closed = true
					i++
					break
				}
				if c == '\\' {
					if i+1 >= n {
						return nil, scenarioError(line, "escape inválido")
					}
					switch text[i+1] {
					case 'n':
						value = append(value, '\n')
						i += 2
					case 'r':
						value = append(value, '\r')
						i += 2
					case 't':
						value = append(value, '\t')
						i += 2
					case '\\':
						value = append(value, '\\')
						i += 2
					case '"':
						value = append(value, '"')
						i += 2
					case 'x':
						if i+3 >= n || !isHex(text[i+2]) || !isHex(text[i+3]) {
							return nil, scenarioError(line, "escape inválido")
						}
						v, _ := strconv.ParseUint(string(text[i+2:i+4]), 16, 8)
						value = append(value, byte(v))
						i += 4
					default:
						return nil, scenarioError(line, "escape inválido")
					}
					continue
				}
				value = append(value, c)
				i++
			}
			if !closed {
				return nil, scenarioError(line, "cadena sin cerrar")
			}
			repeat := defaultRepeatOnce
			if i < n && text[i] == '*' {
				i++
				start := i
				for i < n && isDigit(text[i]) {
					i++
				}
				digits := text[start:i]
				if len(digits) == 0 || len(digits) > 7 {
					return nil, scenarioError(line, "repetición inválida")
				}
				repeat, _ = strconv.Atoi(string(digits))
				if repeat < 1 || repeat > maxRepeat {
					return nil, scenarioError(line, "repetición inválida")
				}
			}
			if i < n && text[i] != ' ' && text[i] != '\t' {
				return nil, scenarioError(line, "argumentos inválidos")
			}
			tokens = append(tokens, token{tokenString, value, repeat})
			continue
		}
		start := i
		for i < n && text[i] != ' ' && text[i] != '\t' && text[i] != '"' {
			i++
		}
		if i < n && text[i] == '"' {
			return nil, scenarioError(line, "argumentos inválidos")
		}
		tokens = append(tokens, token{tokenWord, text[start:i], defaultRepeatOnce})
	}
	return tokens, nil
}

func isName(word []byte) bool {
	if len(word) < 1 || len(word) > 16 || word[0] < 'a' || word[0] > 'z' {
		return false
	}
	for _, c := range word {
		if !((c >= 'a' && c <= 'z') || isDigit(c)) {
			return false
		}
	}
	return true
}

func number(word []byte, low, high, line int) (int, error) {
	if len(word) == 0 || len(word) > 9 {
		return 0, scenarioError(line, "argumentos inválidos")
	}
	for _, c := range word {
		if !isDigit(c) {
			return 0, scenarioError(line, "argumentos inválidos")
		}
	}
	value, _ := strconv.Atoi(string(word))
	if value < low || value > high {
		return 0, scenarioError(line, "argumentos inválidos")
	}
	return value, nil
}

func dataValue(tokens []token, line int) ([]byte, error) {
	if len(tokens) == 0 {
		return nil, scenarioError(line, "argumentos inválidos")
	}
	total := 0
	for _, t := range tokens {
		if t.kind != tokenString {
			return nil, scenarioError(line, "argumentos inválidos")
		}
		total += len(t.value) * t.repeat
	}
	if total > maxData {
		return nil, scenarioError(line, "argumentos inválidos")
	}
	out := make([]byte, 0, total)
	for _, t := range tokens {
		for r := 0; r < t.repeat; r++ {
			out = append(out, t.value...)
		}
	}
	return out, nil
}

func validPath(path []byte) bool {
	if len(path) == 0 || bytes.IndexByte(path, 0) >= 0 || path[0] == '/' {
		return false
	}
	for _, part := range bytes.Split(path, []byte("/")) {
		if len(part) == 0 || string(part) == "." || string(part) == ".." {
			return false
		}
	}
	return true
}

func parse(script []byte) ([]command, error) {
	var commands []command
	for index, raw := range bytes.Split(script, []byte("\n")) {
		line := index + 1
		raw = bytes.TrimSuffix(raw, []byte("\r"))
		text := bytes.Trim(raw, " \t")
		if len(text) == 0 || text[0] == '#' {
			continue
		}
		tokens, err := tokenize(text, line)
		if err != nil {
			return nil, err
		}
		if tokens[0].kind != tokenWord {
			return nil, scenarioError(line, "comando desconocido")
		}
		word := string(tokens[0].value)
		args := tokens[1:]
		switch word {
		case commandStart, commandStop:
			if len(args) != 0 {
				return nil, scenarioError(line, "argumentos inválidos")
			}
			commands = append(commands, command{line: line, name: word})
		case commandConnect, commandClose:
			if len(args) != 1 || args[0].kind != tokenWord {
				return nil, scenarioError(line, "argumentos inválidos")
			}
			if !isName(args[0].value) {
				return nil, scenarioError(line, "nombre de conexión inválido")
			}
			commands = append(commands, command{line: line, name: word, arg: args[0].value})
		case commandSend:
			if len(args) < 2 || args[0].kind != tokenWord {
				return nil, scenarioError(line, "argumentos inválidos")
			}
			if !isName(args[0].value) {
				return nil, scenarioError(line, "nombre de conexión inválido")
			}
			data, err := dataValue(args[1:], line)
			if err != nil {
				return nil, err
			}
			commands = append(commands, command{line: line, name: word, arg: args[0].value, data: data})
		case commandRecv:
			if len(args) != 2 || args[0].kind != tokenWord || args[1].kind != tokenWord {
				return nil, scenarioError(line, "argumentos inválidos")
			}
			if !isName(args[0].value) {
				return nil, scenarioError(line, "nombre de conexión inválido")
			}
			count := recvEOF
			if string(args[1].value) != "eof" {
				var err error
				count, err = number(args[1].value, 1, maxRecv, line)
				if err != nil {
					return nil, err
				}
			}
			commands = append(commands, command{line: line, name: word, arg: args[0].value, count: count})
		case commandSleep:
			if len(args) != 1 || args[0].kind != tokenWord {
				return nil, scenarioError(line, "argumentos inválidos")
			}
			ms, err := number(args[0].value, 0, maxSleepMs, line)
			if err != nil {
				return nil, err
			}
			commands = append(commands, command{line: line, name: word, count: ms})
		case commandFile:
			if len(args) < 2 {
				return nil, scenarioError(line, "argumentos inválidos")
			}
			if args[0].repeat != 1 || !validPath(args[0].value) {
				return nil, scenarioError(line, "ruta de archivo inválida")
			}
			data, err := dataValue(args[1:], line)
			if err != nil {
				return nil, err
			}
			commands = append(commands, command{line: line, name: word, arg: args[0].value, data: data})
		default:
			return nil, scenarioError(line, "comando desconocido")
		}
	}
	return commands, nil
}

// ---------------------------------------------------------------------------
// Transcripción

func emit(out *bufio.Writer, name []byte, arrow string, data []byte) {
	if len(data) == 0 {
		return
	}
	prefix := string(name) + " " + arrow + " "
	var current []byte
	for _, c := range data {
		switch {
		case c == '\n':
			current = append(current, '\\', 'n')
			out.WriteString(prefix)
			out.Write(current)
			out.WriteByte('\n')
			current = current[:0]
		case c == '\r':
			current = append(current, '\\', 'r')
		case c == '\t':
			current = append(current, '\\', 't')
		case c == '\\':
			current = append(current, '\\', '\\')
		case c >= 0x20 && c <= 0x7e:
			current = append(current, c)
		default:
			current = append(current, fmt.Sprintf("\\x%02x", c)...)
		}
	}
	if len(current) > 0 {
		out.WriteString(prefix)
		out.Write(current)
		out.WriteByte('\n')
	}
}

// ---------------------------------------------------------------------------
// Servidor

func freePort() (int, error) {
	probe, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return 0, fail("no se pudo elegir un puerto libre")
	}
	port := probe.Addr().(*net.TCPAddr).Port
	probe.Close()
	return port, nil
}

func portTaken(port int) bool {
	probe, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil {
		return true
	}
	probe.Close()
	return false
}

func describe(state *os.ProcessState) string {
	if status, ok := state.Sys().(syscall.WaitStatus); ok && status.Signaled() {
		return fmt.Sprintf("señal %d", int(status.Signal()))
	}
	return fmt.Sprintf("código %d", state.ExitCode())
}

type server struct {
	command   []string
	directory string
	log       string
	port      int
	cmd       *exec.Cmd
	done      chan struct{}
	starts    int
}

func (s *server) running() bool { return s.cmd != nil }

func (s *server) spawn() error {
	args := append(append([]string{}, s.command[1:]...), "--port", strconv.Itoa(s.port), "--directory", s.directory)
	cmd := exec.Command(s.command[0], args...)
	// La salida del servidor va a un archivo, nunca a las tuberías del arnés:
	// un proceso que sobreviviera no las dejaría abiertas.
	log, err := os.OpenFile(s.log, os.O_WRONLY|os.O_CREATE|os.O_APPEND, 0o644)
	if err != nil {
		return fail("no se pudo crear el registro del servidor")
	}
	defer log.Close()
	cmd.Stdin = nil
	cmd.Stdout = log
	cmd.Stderr = log
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	if err := cmd.Start(); err != nil {
		return fail("no se pudo iniciar el servidor: comando no encontrado o no ejecutable")
	}
	s.cmd = cmd
	s.done = make(chan struct{})
	done := s.done
	go func() {
		cmd.Wait()
		close(done)
	}()
	return nil
}

func (s *server) exited() bool {
	select {
	case <-s.done:
		return true
	default:
		return false
	}
}

func (s *server) start() error {
	if s.running() {
		return fail("el servidor ya está en marcha")
	}
	first := s.port == 0
	if first {
		port, err := freePort()
		if err != nil {
			return err
		}
		s.port = port
	}
	s.starts++
	attempts := 0
	if err := s.spawn(); err != nil {
		return err
	}
	deadline := time.Now().Add(startDeadlineMs * time.Millisecond)
	for {
		if s.exited() {
			state := s.cmd.ProcessState
			s.reapGroup()
			s.cmd = nil
			if first && attempts < 2 && portTaken(s.port) {
				attempts++
				port, err := freePort()
				if err != nil {
					return err
				}
				s.port = port
				if err := s.spawn(); err != nil {
					return err
				}
				deadline = time.Now().Add(startDeadlineMs * time.Millisecond)
				continue
			}
			message := fmt.Sprintf("el servidor terminó (%s) antes de aceptar conexiones en 127.0.0.1:%d", describe(state), s.port)
			if s.starts > 1 {
				message += "; si bind falló con «address already in use», activa SO_REUSEADDR antes de bind"
			}
			return fail("%s", message)
		}
		probe, err := net.DialTimeout("tcp4", fmt.Sprintf("127.0.0.1:%d", s.port), 500*time.Millisecond)
		if err == nil {
			probe.Close()
			return nil
		}
		if !time.Now().Before(deadline) {
			return fail("el servidor no aceptó conexiones en 127.0.0.1:%d en %d ms", s.port, startDeadlineMs)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func (s *server) signalGroup(sig syscall.Signal) {
	if s.cmd != nil && s.cmd.Process != nil {
		syscall.Kill(-s.cmd.Process.Pid, sig)
	}
}

// reapGroup termina también los procesos hijos que el servidor haya creado.
func (s *server) reapGroup() { s.signalGroup(syscall.SIGKILL) }

func (s *server) checkAlive() error {
	if s.cmd == nil {
		return nil
	}
	if s.exited() {
		state := s.cmd.ProcessState
		s.reapGroup()
		s.cmd = nil
		return fail("el servidor terminó inesperadamente (%s)", describe(state))
	}
	return nil
}

func (s *server) stop() error {
	if !s.running() {
		return fail("el servidor no está en marcha")
	}
	if err := s.checkAlive(); err != nil {
		return err
	}
	s.signalGroup(syscall.SIGTERM)
	select {
	case <-s.done:
	case <-time.After(stopGraceMs * time.Millisecond):
		s.signalGroup(syscall.SIGKILL)
		<-s.done
	}
	s.reapGroup()
	s.cmd = nil
	return nil
}

func (s *server) kill() {
	if s.cmd != nil {
		s.signalGroup(syscall.SIGKILL)
		<-s.done
		s.cmd = nil
	}
}

// ---------------------------------------------------------------------------
// Conexiones

type connection struct {
	conn    *net.TCPConn
	pending []byte
	eof     bool
}

func run(commands []command, srv *server, out *bufio.Writer) (err error) {
	connections := map[string]*connection{}
	defer func() {
		for _, c := range connections {
			c.conn.Close()
		}
	}()
	for _, cmd := range commands {
		name := string(cmd.arg)
		switch cmd.name {
		case commandFile:
			target := filepath.Join(srv.directory, string(cmd.arg))
			if os.MkdirAll(filepath.Dir(target), 0o755) != nil || os.WriteFile(target, cmd.data, 0o644) != nil {
				return fail("no se pudo escribir el archivo %s", name)
			}
		case commandStart:
			if err := srv.start(); err != nil {
				return err
			}
			out.WriteString("server start\n")
		case commandStop:
			if err := srv.stop(); err != nil {
				return err
			}
			out.WriteString("server stop\n")
		case commandSleep:
			time.Sleep(time.Duration(cmd.count) * time.Millisecond)
		case commandConnect:
			if _, open := connections[name]; open {
				return fail("%s: la conexión ya está abierta", name)
			}
			if len(connections) >= maxConnections {
				return fail("%s: demasiadas conexiones abiertas", name)
			}
			if srv.port == 0 {
				return fail("el servidor no está en marcha")
			}
			c, err := net.DialTimeout("tcp4", fmt.Sprintf("127.0.0.1:%d", srv.port), connectTimeoutMs*time.Millisecond)
			if err != nil {
				return fail("%s: no se pudo conectar a 127.0.0.1:%d", name, srv.port)
			}
			tcp := c.(*net.TCPConn)
			tcp.SetNoDelay(true)
			connections[name] = &connection{conn: tcp}
			out.WriteString(name + " connect\n")
		case commandClose:
			c, open := connections[name]
			if !open {
				return fail("%s: la conexión no está abierta", name)
			}
			c.conn.Close()
			delete(connections, name)
			out.WriteString(name + " close\n")
		case commandSend:
			c, open := connections[name]
			if !open {
				return fail("%s: la conexión no está abierta", name)
			}
			emit(out, cmd.arg, ">", cmd.data)
			c.conn.SetWriteDeadline(time.Now().Add(writeDeadlineMs * time.Millisecond))
			if _, err := c.conn.Write(cmd.data); err != nil {
				var netErr net.Error
				if errors.As(err, &netErr) && netErr.Timeout() {
					out.WriteString(name + " timeout\n")
					return fail("%s: se agotó el tiempo de espera (%d ms) al enviar", name, writeDeadlineMs)
				}
				// El servidor ya cerró: la siguiente lectura lo mostrará como eof.
			}
		case commandRecv:
			c, open := connections[name]
			if !open {
				return fail("%s: la conexión no está abierta", name)
			}
			if err := receive(c, cmd.arg, cmd.count, out); err != nil {
				return err
			}
		}
	}
	for key, c := range connections {
		c.conn.Close()
		delete(connections, key)
	}
	return srv.checkAlive()
}

func receive(c *connection, name []byte, count int, out *bufio.Writer) error {
	label := string(name)
	deadline := time.Now().Add(readDeadlineMs * time.Millisecond)
	buffer := make([]byte, readChunk)
	for {
		if count != recvEOF && len(c.pending) >= count {
			emit(out, name, "<", c.pending[:count])
			c.pending = append([]byte{}, c.pending[count:]...)
			return nil
		}
		if c.eof {
			emit(out, name, "<", c.pending)
			c.pending = nil
			out.WriteString(label + " eof\n")
			return nil
		}
		if !time.Now().Before(deadline) {
			got := len(c.pending)
			emit(out, name, "<", c.pending)
			c.pending = nil
			out.WriteString(label + " timeout\n")
			if count == recvEOF {
				return fail("%s: se agotó el tiempo de espera (%d ms) esperando el cierre de la conexión (llegaron %d bytes)", label, readDeadlineMs, got)
			}
			return fail("%s: se agotó el tiempo de espera (%d ms): se esperaban %d bytes y llegaron %d", label, readDeadlineMs, count, got)
		}
		c.conn.SetReadDeadline(deadline)
		n, err := c.conn.Read(buffer)
		if n > 0 {
			c.pending = append(c.pending, buffer[:n]...)
		}
		if err != nil {
			var netErr net.Error
			if errors.As(err, &netErr) && netErr.Timeout() {
				continue
			}
			c.eof = true
		}
	}
}

// dumpLog copia a stderr lo que escribió el servidor, como máximo maxLog bytes.
func dumpLog(path string) {
	file, err := os.Open(path)
	if err != nil {
		return
	}
	defer file.Close()
	data, _ := io.ReadAll(io.LimitReader(file, maxLog))
	size := int64(len(data))
	if info, err := file.Stat(); err == nil {
		size = info.Size()
	}
	os.Stderr.Write(data)
	if len(data) > 0 && data[len(data)-1] != '\n' {
		os.Stderr.Write([]byte("\n"))
	}
	if size > maxLog {
		fmt.Fprintf(os.Stderr, "[registro del servidor truncado: se omitieron %d bytes]\n", size-maxLog)
	}
}

// ---------------------------------------------------------------------------

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "error: uso: harness <comando del servidor> [argumentos...]")
		os.Exit(2)
	}
	script, err := io.ReadAll(os.Stdin)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error: no se pudo leer el escenario")
		os.Exit(1)
	}
	commands, err := parse(script)
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
	root, err := os.MkdirTemp("", "shipcode-http.")
	if err == nil {
		err = os.Mkdir(filepath.Join(root, "www"), 0o755)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "error: no se pudo crear el directorio temporal")
		os.Exit(1)
	}
	srv := &server{command: os.Args[1:], directory: filepath.Join(root, "www"), log: filepath.Join(root, "server.log")}
	out := bufio.NewWriterSize(os.Stdout, 65536)

	signals := make(chan os.Signal, 1)
	signal.Notify(signals, syscall.SIGINT, syscall.SIGTERM, syscall.SIGHUP)
	go func() {
		sig := <-signals
		srv.signalGroup(syscall.SIGKILL)
		os.RemoveAll(root)
		os.Exit(128 + int(sig.(syscall.Signal)))
	}()

	var errs []error
	if err := run(commands, srv, out); err != nil {
		errs = append(errs, err)
		if srv.running() {
			if extra := srv.checkAlive(); extra != nil {
				errs = append(errs, extra)
			}
		}
	}
	out.Flush()
	srv.kill()
	dumpLog(srv.log)
	for _, err := range errs {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
	}
	os.RemoveAll(root)
	if len(errs) > 0 {
		os.Exit(1)
	}
	os.Exit(0)
}
