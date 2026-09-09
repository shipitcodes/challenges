## Redirección de Entrada y Combinaciones (<)

El operador `<` redirige la entrada estándar (`stdin`) para que el comando lea su entrada desde un archivo existente en lugar del teclado. Además, se pueden combinar redirecciones de entrada y salida en una sola línea (`cmd < entrada.txt > salida.txt`).

### Modelo mental: Apertura en solo lectura y duplicación

- Se abre el archivo de entrada con `open(filename, O_RDONLY)`.
- Si el archivo no existe: se emite un error de sistema (`No such file or directory`) y se cancela la ejecución con código 1.
- Si abre con éxito: `dup2(fd, STDIN_FILENO)` y se cierra el descriptor sobrante.

### Tu objetivo en esta etapa

Implementar redirección de entrada y su combinación con salidas para `op: "input-redirection"`.

#### Formato de Entrada

```json
{
  "op": "input-redirection",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "input-redirection",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "input-redirection"` y `fixture`.
2. **Abre archivo de entrada**: Verifica permisos de lectura.
3. **Aplica `dup2` sobre stdin**: Conecta al descriptor 0.
4. **Emite la salida**: Escribe `{"capability":"input-redirection","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Redirige stdin desde archivos con `<`.
- ✅ Permite combinar `<` y `>` simultáneamente.
