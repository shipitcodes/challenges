## Comandos Internos del Shell (cd, pwd, exit)

Ciertos comandos **no pueden** ejecutarse en un proceso hijo mediante `fork`, porque deben alterar el estado del propio shell:

- **`cd <dir>`**: Si se ejecutara en un hijo, cambiaría el directorio del hijo, pero al terminar, el padre (el shell) seguiría en el mismo directorio original. Debe ejecutarse con la llamada al sistema `chdir()` en el proceso padre.
- **`pwd`**: Muestra el directorio de trabajo actual del shell (`getcwd()`).
- **`exit [code]`**: Termina el proceso del shell.

### Modelo mental: Intercepción previa a fork

Antes de hacer `fork()`, el shell comprueba si `argv[0]` coincide con un comando interno (_builtin_):

- Si coincide: se ejecuta la función interna en el proceso padre y se retorna su código sin llamar a `fork`.
- Si no coincide: se procede con la ruta normal de `fork-exec`.

### Tu objetivo en esta etapa

Implementar los comandos internos `cd`, `pwd` y `exit` en el proceso padre para `op: "builtins"`.

#### Formato de Entrada

```json
{
  "op": "builtins",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "builtins",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "builtins"` y `fixture`.
2. **Intercepta comandos internos**:
   - `cd`: Cambia el directorio activo mediante `chdir`. Maneja rutas relativas, absolutas y `~`.
   - `pwd`: Imprime el directorio actual obtenido con `getcwd`.
   - `exit`: Termina el shell con el código proporcionado (o 0).
3. **Emite la salida**: Escribe `{"capability":"builtins","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Ejecuta `cd`, `pwd` y `exit` en el proceso del shell sin hacer fork.
- ✅ Modifica el directorio de trabajo del shell correctamente.
