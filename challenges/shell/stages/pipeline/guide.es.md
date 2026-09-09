## Tuberías Encadenadas Múltiples (Chained Pipelines: cmd1 | cmd2 | ... | cmdN)

Un pipeline puede encadenar una cantidad arbitraria $N$ de comandos (`cat file | grep foo | sort | uniq -c`).

### Modelo mental: $N-1$ tuberías en serie

- Para $N$ comandos se crean $N-1$ tuberías.
- El comando $i$:
  - Si $i > 0$ (no es el primero): su `stdin` se conecta a `pipe[i-1][0]`.
  - Si $i < N-1$ (no es el último): su `stdout` se conecta a `pipe[i][1]`.
- Cada proceso hijo debe cerrar todos los descriptores de todas las tuberías excepto los que usó con `dup2`.
- El proceso padre debe cerrar los $2(N-1)$ descriptores y esperar a que los $N$ hijos concluyan.

### Tu objetivo en esta etapa

Gestionar pipelines de longitud arbitraria para `op: "pipeline"`.

#### Formato de Entrada

```json
{
  "op": "pipeline",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "pipeline",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "pipeline"` y `fixture`.
2. **Crea arreglo de pipes**: Instancia $N-1$ pares de tuberías.
3. **Lanza $N$ procesos hijos**: Redirige extremos de entrada y salida según la posición del comando.
4. **Limpia descriptores**: Cierra todos los pipes en el padre y espera a todos los hijos.
5. **Emite la salida**: Escribe `{"capability":"pipeline","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Soporta encadenamiento de 3 o más comandos con pipes.
- ✅ Cierra todos los descriptores sin fugas ni bloqueos.
