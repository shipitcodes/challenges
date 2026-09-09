## Búsqueda Multifichero y Conteo (-c)

En el mundo real, `grep` suele ejecutarse sobre varios archivos simultáneamente. La bandera `-c` modifica el comportamiento para que no imprima las líneas coincidentes, sino el **conteo total de líneas coincidentes por archivo**.

### Modelo mental: Conteo por fichero

Cuando la bandera `"c"` está presente y se recibe una lista de archivos `files: [[nombre1, contenido1], [nombre2, contenido2], ...]`:

- Se cuenta cuántas líneas coinciden en cada archivo de forma independiente.
- La salida devuelve un arreglo `counts: [[nombre, conteo], ...]` conservando el orden de los archivos.
- El código de salida `exit` es `0` si **al menos un archivo** tuvo 1 o más coincidencias; si todos los archivos tuvieron conteo `0`, el código es `1`.

### Tu objetivo en esta etapa

Soportar búsquedas sobre el arreglo `files` con la bandera de conteo `"c"`.

#### Formato de Entrada

```json
{
  "op": "search",
  "pattern": "a",
  "flags": ["c"],
  "files": [
    ["uno.txt", "a\nb\na\n"],
    ["dos.txt", "b\n"]
  ]
}
```

#### Formato de Salida

```json
{
  "counts": [
    ["uno.txt", 2],
    ["dos.txt", 0]
  ],
  "exit": 0
}
```

### Qué debes hacer paso a paso

1. **Detecta modo multiarchivo y conteo**:
   - Revisa si la entrada incluye `files`.
   - Verifica si `flags` contiene `"c"`.
2. **Procesa cada archivo**:
   - Para cada par `[filename, content]` en `files`:
     - Divide el contenido en líneas.
     - Cuenta cuántas líneas satisfacen la condición de búsqueda (respetando banderas como `"v"` o `"i"`).
     - Agrega `[filename, count]` al arreglo `counts`.
3. **Determina el código de salida global**:
   - Si la suma de conteos de todos los archivos es $> 0$, `exit = 0`.
   - Si ningún archivo tuvo coincidencias (todos en 0), `exit = 1`.
4. **Emite la salida**: Escribe `{"counts": [...], "exit": <0 o 1>}` en stdout.

### Criterios de aceptación

- ✅ Produce el par `[nombre, conteo]` para cada archivo en el orden recibido.
- ✅ Respeta banderas combinadas (como invertir con `"v"`).
- ✅ Fija `exit: 0` si algún archivo tuvo coincidencias, y `exit: 1` si todos fueron cero.
