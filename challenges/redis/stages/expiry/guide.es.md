## Expiración perezosa y activa

Descarta claves vencidas al leerlas y mediante muestreo sin bloquear el servidor. Mantén compatibles los comandos incorporados antes.

### Contrato observable

El arnés recibe JSON; los valores RESP crudos se escapan dentro de cadenas. El mismo parser y ejecutor deben poder conectarse después a un socket real.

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

produce:

```json
{ "deleted": ["a", "c"], "remaining": ["b"] }
```

Emite JSON compacto con salto final. Una solicitud inválida deja stdout vacío, escribe `error` en stderr y termina con código distinto de cero.

### Implementación

Separa el parser incremental de RESP, el despacho de comandos, el almacén y la serialización. Los tamaños RESP cuentan bytes. Cada cliente necesita su propio buffer y estado transaccional; el diccionario de datos no debe guardar una respuesta a medio construir.

Prueba fragmentación en cualquier byte, valores nulos, aridad incorrecta y comandos en distintas mayúsculas. Cuando intervenga el tiempo, usa exclusivamente el reloj recibido por el arnés.

### Criterios de aceptación

- El ejemplo produce la respuesta exacta.
- Un comando fallido no corrompe datos.
- Las colecciones y snapshots tienen orden determinista.
