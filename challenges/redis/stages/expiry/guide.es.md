## Ciclo de Expiración Activa

Si Redis solo eliminara claves cuando alguien intenta leerlas (expiración perezosa), las claves que nunca se vuelven a consultar se quedarían para siempre en memoria. Por eso, Redis ejecuta periódicamente un ciclo de expiración activa que muestrea claves aleatorias y elimina las que ya expiraron.

### Modelo mental: Muestreo y recolección de claves caducadas

En este ciclo de mantenimiento:

1. Se recibe una muestra de claves candidatas (`sample`).
2. Se compara la expiración de cada clave contra el reloj actual (`nowMs`).
3. Toda clave cuya fecha de expiración sea menor o igual a `nowMs` se elimina del almacén y se añade a la lista de claves `deleted`.
4. Las claves válidas o que aún no vencen permanecen en la lista `remaining`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "expire-cycle"`, el reloj actual `nowMs`, una lista de claves con su expiración `keys: [[clave, expiraMs], ...]` y la muestra a evaluar `sample`. Devolver las listas ordenadas de claves eliminadas y claves restantes.

#### Formato de Entrada

```json
{
  "op": "expire-cycle",
  "nowMs": 5000,
  "keys": [
    ["a", 1000],
    ["b", 6000],
    ["c", 4000]
  ],
  "sample": ["a", "b", "c"]
}
```

#### Formato de Salida

```json
{
  "deleted": ["a", "c"],
  "remaining": ["b"]
}
```

### Qué debes hacer paso a paso

1. **Inicializa el estado**: Carga las claves y sus tiempos de expiración en un mapa asociativo.
2. **Evalúa las claves de la muestra**:
   - Para cada clave en `sample`:
     - Obtén su tiempo de expiración `expiraMs`.
     - Si `expiraMs <= nowMs`: la clave ha caducado. Elimínala y agrégala a `deleted`.
     - Si `expiraMs > nowMs` o es `null` (no expira): consérvala y agrégala a `remaining`.
3. **Conserva el orden relativo**: Asegura que los elementos en `deleted` y `remaining` sigan el orden en que aparecieron en `sample`.
4. **Emite la salida**: Escribe el objeto `{"deleted": [...], "remaining": [...]}` en stdout.

### Criterios de aceptación

- ✅ Identifica y recolecta todas las claves expiradas en `sample`.
- ✅ Mantiene en `remaining` las claves aún vigentes.
- ✅ Produce salida determinista respetando el tiempo `nowMs`.
