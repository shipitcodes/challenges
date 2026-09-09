## Sistema de Tipos y Errores de Protocolo: WRONGTYPE

Redis no es solo un almacén de cadenas; soporta listas, hashes, sets, etc. Cada clave almacena un tipo de dato concreto. Si un comando intenta operar sobre una clave que contiene un tipo incompatible (por ejemplo, intentar hacer `GET` sobre una lista o `LPUSH` sobre una cadena), Redis debe rechazar la operación con un error de tipo estándar.

### Modelo mental: Errores RESP y etiquetado de tipos

Un error en RESP comienza con el prefijo menos (`-`):

- Error estándar de tipo incompatible:
  `-WRONGTYPE Operation against a key holding the wrong kind of value\r\n`
  Importante: un comando fallido por `WRONGTYPE` **no debe alterar ni corromper** el dato ya existente en la clave.

### Tu objetivo en esta etapa

Asociar un tipo a cada entrada del almacén (por ejemplo `{ type: "string", value: "x" }` o `{ type: "list", value: [...] }`) y validar la compatibilidad antes de ejecutar operaciones.

#### Formato de Entrada

```json
{
  "op": "execute",
  "commands": [
    ["SET", "a", "x"],
    ["LPUSH", "a", "y"],
    ["GET", "a"]
  ]
}
```

#### Formato de Salida

```json
{
  "replies": [
    "+OK\r\n",
    "-WRONGTYPE Operation against a key holding the wrong kind of value\r\n",
    "$1\r\nx\r\n"
  ]
}
```

### Qué debes hacer paso a paso

1. **Estructura con tipo**: Modifica las entradas del almacén para guardar `{ type: "string" | "list", value: ... }`.
2. **Valida el tipo antes de ejecutar**:
   - Si se ejecuta un comando de cadena (`GET`, `SET`) sobre una clave existente cuyo tipo sea `"list"`, responde con:
     `"-WRONGTYPE Operation against a key holding the wrong kind of value\r\n"`.
   - Si se ejecuta un comando de lista (`LPUSH`, `RPUSH`) sobre una clave existente cuyo tipo sea `"string"`, responde exactamente con el mismo mensaje de error.
3. **Preserva los datos existentes**: Cuando ocurra un error `WRONGTYPE`, no modifiques el valor original de la clave.
4. **Emite la salida**: Escribe el objeto `{"replies": [...]}` en stdout.

### Criterios de aceptación

- ✅ Retorna el error de tipo exacto cuando la operación no coincide con el tipo de la clave.
- ✅ Un fallo por tipo no destruye ni modifica los datos almacenados previamente.
