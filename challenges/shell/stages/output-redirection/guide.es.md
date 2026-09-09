## Redirección de Salida a Archivos (> y >>)

La redirección de salida permite enviar los resultados de un comando directamente a un archivo en disco:

- **Sobrescritura (`>`)**: Si el archivo existe, lo trunca a cero bytes. Si no existe, lo crea.
- **Anexado (`>>`)**: Si el archivo existe, añade los nuevos datos al final sin borrar lo previo. Si no existe, lo crea.

### Modelo mental: Banderas de apertura de archivo

- Para `>`: `open(filename, O_WRONLY | O_CREAT | O_TRUNC, 0644)`.
- Para `>>`: `open(filename, O_WRONLY | O_CREAT | O_APPEND, 0644)`.
- En el proceso hijo, se sustituye `stdout` con el descriptor del archivo mediante `dup2(fd, STDOUT_FILENO)` y luego se cierra `fd`.

### Tu objetivo en esta etapa

Implementar redirección de salida con sobrescritura y modo append para `op: "output-redirection"`.

#### Formato de Entrada

```json
{
  "op": "output-redirection",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "output-redirection",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "output-redirection"` y `fixture`.
2. **Detecta operadores `>` y `>>`**:
   - Extrae el nombre del archivo destino de los tokens.
   - Abre el archivo con las banderas adecuadas (`O_TRUNC` o `O_APPEND`).
3. **Redirige stdout con `dup2`**: Conecta el descriptor al canal 1.
4. **Emite la salida**: Escribe `{"capability":"output-redirection","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Redirige la salida a archivos con `>` y `>>`.
- ✅ Aplica permisos estándar de archivo (`0644`).
