## Búsqueda de Ejecutables en la Variable PATH

Cuando el usuario escribe `python` o `git`, no escribe la ruta completa como `/usr/bin/python`. El shell debe buscar el archivo en la lista de directorios especificados en la variable de entorno `$PATH`.

### Modelo mental: Resolución secuencial de rutas

1. Si el comando contiene una barra inclinada (`/`), como `./script.sh` o `/bin/ls`, es una ruta directa y no se busca en `PATH`.
2. Si no contiene `/`:
   - Se obtiene el valor de la variable de entorno `PATH` (ej. `/usr/local/bin:/usr/bin:/bin`).
   - Se divide la cadena por dos puntos (`:`).
   - Por cada directorio, se prueba si existe el archivo con permisos de ejecución: `access(filepath, X_OK)`.
   - El primer archivo ejecutable encontrado se selecciona para ejecutar con `exec`.
   - Si ningún directorio lo contiene, se emite error: `command not found` y código 127.

### Tu objetivo en esta etapa

Resolver ejecutables buscando a través de los directorios de `PATH` para `op: "path-search"`.

#### Formato de Entrada

```json
{
  "op": "path-search",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "path-search",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "path-search"` y `fixture`.
2. **Implementa resolución en PATH**:
   - Divide `PATH` por dos puntos `:`.
   - Verifica la existencia y permisos de ejecución de cada candidato.
3. **Emite la salida**: Escribe `{"capability":"path-search","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Resuelve ejecutables recorriendo directorios de `PATH`.
- ✅ Respeta rutas directas con `/` sin consultar `PATH`.
