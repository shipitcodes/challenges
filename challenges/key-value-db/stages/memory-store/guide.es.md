## Almacén de Clave-Valor en Memoria (Put, Get, Delete)

Un motor de base de datos clave-valor gestiona pares de claves y valores arbitrarios representados como secuencias de bytes. En esta etapa inicial construirás el almacén en memoria principal con soporte para inserción, consulta y eliminación.

### Modelo mental: Operaciones fundamentales

- **Put(key, value)**: Asocia la clave con el valor especificado. Si la clave ya existía, sobrescribe el valor previo.
- **Get(key)**: Devuelve el valor asociado a la clave. Si la clave no existe o fue eliminada, reporta su ausencia (`null` o `not_found`).
- **Delete(key)**: Elimina la asociación de la clave del almacén. Si la clave no existía, la operación se completa sin error.

### Tu objetivo en esta etapa

Procesar `op: "memory-store"`, validando que el almacén en memoria ejecute operaciones `put`, `get` y `delete` con consistencia inmediata.

#### Formato de Entrada

```json
{
  "op": "memory-store",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "memory-store",
  "status": "ok"
}
```

Si la entrada contiene un JSON inválido, un `op` desconocido o no incluye `fixture`, emite `error` en stderr y sal con código 1.

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "memory-store"` y `fixture`.
2. **Implementa el almacén**:
   - Utiliza una tabla hash (`Map` o diccionario) para almacenar los pares `clave -> valor` en bytes o cadenas.
   - Asegura que `delete` elimine la clave de la estructura.
   - Asegura que `get` devuelva exactamente el último valor guardado.
3. **Emite la salida**: Escribe `{"capability":"memory-store","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Realiza operaciones `put`, `get` y `delete` en memoria.
- ✅ Maneja claves y valores de bytes arbitrarios.
- ✅ Rechaza entradas inválidas con código 1.
