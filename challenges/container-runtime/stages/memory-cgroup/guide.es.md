## Limitación de Memoria con cgroups v2

Los **Control Groups (cgroups)** permiten limitar y medir los recursos (memoria, CPU, E/S) que puede consumir un contenedor. En cgroups v2, la configuración se realiza escribiendo valores en archivos del pseudo-sistema de archivos `/sys/fs/cgroup`.

### Modelo mental: Archivos de cgroup v2 para Memoria

Para limitar la memoria y asignar el proceso al grupo:

1. Se escribe el límite en bytes en el archivo `<nombre>/memory.max`.
2. Se escribe el identificador de proceso (`pid`) en el archivo `<nombre>/cgroup.procs`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "memory-limit"`, el nombre del grupo `name`, el `pid` y el límite en `bytes`. Devolver la lista de escrituras en archivos en `writes: [[ruta, contenido], ...]`.

#### Formato de Entrada

```json
{
  "op": "memory-limit",
  "name": "demo",
  "pid": 42,
  "bytes": 67108864
}
```

#### Formato de Salida

```json
{
  "writes": [
    ["demo/memory.max", "67108864"],
    ["demo/cgroup.procs", "42"]
  ]
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba que `op === "memory-limit"`, `pid > 0` y `bytes > 0`.
2. **Construye las operaciones de escritura**:
   - `["${name}/memory.max", String(bytes)]`
   - `["${name}/cgroup.procs", String(pid)]`
3. **Emite la salida**: Escribe `{"writes": writes}` en stdout.

### Criterios de aceptación

- ✅ Genera las dos escrituras a los archivos de cgroup v2 en orden.
- ✅ Convierte números a cadenas de texto exactas.
