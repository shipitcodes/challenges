## Trabajos en Segundo Plano y Limpieza de Zombis (Background & waitpid WNOHANG)

Cuando una línea de comando termina con el operador `&` (ej. `sleep 10 &`), el shell no espera a que el proceso termine: retorna inmediatamente el control al usuario e imprime el identificador del trabajo (_job ID_) y el PID.

### Modelo mental: Tabla de trabajos y recolección no bloqueante

1. **Lanzamiento en background**:
   - Se crea el hijo con `fork-exec`, pero el padre **no** llama a `waitpid` bloqueante.
   - Se registra en la tabla de trabajos: `[job_id, pid, command_str]`.
2. **Limpieza no bloqueante de procesos zombi**:
   - Cuando un proceso hijo termina sin que su padre lo espere, se convierte en un proceso _zombie_ consumiendo una ranura en la tabla de procesos del kernel.
   - Antes de mostrar cada nuevo prompt, el shell invoca `waitpid(-1, &status, WNOHANG)` en un bucle para recolectar todos los hijos en background que hayan terminado, informando al usuario y liberando sus recursos.

### Tu objetivo en esta etapa

Gestionar procesos en segundo plano y recolectar zombis con WNOHANG para `op: "background-jobs"`.

#### Formato de Entrada

```json
{
  "op": "background-jobs",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "background-jobs",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "background-jobs"` y `fixture`.
2. **Reconoce operador `&`**: Ejecuta el hijo en segundo plano sin bloquear.
3. **Limpia hijos con WNOHANG**: Ejecuta `waitpid(-1, &status, WNOHANG)` periódicamente para evitar zombis.
4. **Emite la salida**: Escribe `{"capability":"background-jobs","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Lanza comandos en segundo plano con el sufijo `&`.
- ✅ Recolecta procesos terminados con `WNOHANG` evitando zombis.
