## Tubería Simple entre Dos Procesos (Single Pipe: cmd1 | cmd2)

El operador tubería (`|`) conecta la salida estándar (`stdout`) del primer comando con la entrada estándar (`stdin`) del segundo comando, permitiendo componer programas Unix.

### Modelo mental: Descriptores de archivo y dup2

1. Se crea un pipe con `pipe(pipefd)`:
   - `pipefd[0]`: extremo de lectura.
   - `pipefd[1]`: extremo de escritura.
2. **Hijo 1 (`cmd1`)**:
   - Conecta `stdout` al extremo de escritura: `dup2(pipefd[1], STDOUT_FILENO)`.
   - Cierra ambos extremos `pipefd[0]` y `pipefd[1]`.
   - Ejecuta `cmd1`.
3. **Hijo 2 (`cmd2`)**:
   - Conecta `stdin` al extremo de lectura: `dup2(pipefd[0], STDIN_FILENO)`.
   - Cierra ambos extremos `pipefd[0]` y `pipefd[1]`.
   - Ejecuta `cmd2`.
4. **Padre**:
   - **Crucial**: Debe cerrar ambos extremos `pipefd[0]` y `pipefd[1]` en el proceso padre. De no hacerlo, el extremo de escritura permanecerá abierto y el hijo 2 nunca recibirá la señal de fin de archivo (EOF), bloqueándose indefinidamente.
   - Espera a ambos hijos con `waitpid`.

### Tu objetivo en esta etapa

Implementar la tubería simple `cmd1 | cmd2` para `op: "single-pipe"`.

#### Formato de Entrada

```json
{
  "op": "single-pipe",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "single-pipe",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "single-pipe"` y `fixture`.
2. **Crea el pipe**: Llama a `pipe()`.
3. **Bifurca ambos hijos**:
   - Redirige descriptores con `dup2`.
   - Cierra descriptores no utilizados.
4. **Cierra descriptores en el padre**: Cierra extremos del pipe y espera con `waitpid`.
5. **Emite la salida**: Escribe `{"capability":"single-pipe","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Conecta stdout de cmd1 con stdin de cmd2.
- ✅ Cierra todos los descriptores sobrantes evitando bloqueos por EOF.
