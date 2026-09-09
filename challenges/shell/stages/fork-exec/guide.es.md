## Creación de Procesos: fork y exec

En los sistemas operativos POSIX, un shell nunca ejecuta programas directamente en su propio proceso (de hacerlo, el shell sería destruido y reemplazado). En su lugar, utiliza el patrón fundamental **fork-exec**.

### Modelo mental: Clonar y reemplazar

1. **`fork()`**: Clona el proceso shell creando un proceso hijo idéntico:
   - El proceso padre recibe el PID del hijo ($> 0$).
   - El proceso hijo recibe $0$.
2. **`execvp(command, argv)`**: En el proceso hijo, reemplaza la imagen de memoria completa con el ejecutable solicitado:
   - Si `exec` tiene éxito, el código original del hijo deja de existir y corre el nuevo programa.
   - Si falla (ej. comando no encontrado), emite un error y llama a `exit(127)`.

### Tu objetivo en esta etapa

Implementar la ejecución de programas externos mediante fork y exec para `op: "fork-exec"`.

#### Formato de Entrada

```json
{
  "op": "fork-exec",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "fork-exec",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "fork-exec"` y `fixture`.
2. **Bifurca el proceso con fork**:
   - En el hijo: invoca la familia `exec` con el comando y sus argumentos.
   - En el padre: conserva el PID del proceso hijo.
3. **Emite la salida**: Escribe `{"capability":"fork-exec","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Clona el proceso mediante `fork` sin afectar al proceso padre.
- ✅ Reemplaza la imagen del hijo con `exec`.
