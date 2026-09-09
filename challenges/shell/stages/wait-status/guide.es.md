## Sincronización y Código de Salida (waitpid)

Tras lanzar un proceso hijo, el shell debe esperar a que este termine antes de volver a solicitar un nuevo comando al usuario. Además, debe capturar el **código de salida** (_exit status_) del proceso hijo para saber si concluyó con éxito ($0$) o con error ($> 0$).

### Modelo mental: Espera y macros de estado

- El proceso padre invoca `waitpid(child_pid, &status, 0)`:
  - Se bloquea hasta que el hijo específico termine su ejecución.
- Inspección del estado:
  - `WIFEXITED(status)`: Devuelve verdadero si el proceso terminó normalmente.
  - `WEXITSTATUS(status)`: Extrae el código de salida devuelto por el hijo (0 a 255).
  - `WIFSIGNALED(status)`: Devuelve verdadero si el proceso fue terminado por una señal (ej. `SIGKILL` o `SIGSEGV`).

### Tu objetivo en esta etapa

Capturar el código de salida del proceso hijo con waitpid para `op: "wait-status"`.

#### Formato de Entrada

```json
{
  "op": "wait-status",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "wait-status",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "wait-status"` y `fixture`.
2. **Espera al hijo con `waitpid`**:
   - Bloquea hasta la terminación del proceso hijo.
   - Extrae el código de salida usando `WEXITSTATUS`.
3. **Emite la salida**: Escribe `{"capability":"wait-status","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Sincroniza la ejecución esperando a que el proceso hijo finalice.
- ✅ Captura y propaga el código de salida del proceso.
