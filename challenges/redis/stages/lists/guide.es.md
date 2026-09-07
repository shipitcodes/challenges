## Listas

Añade LPUSH, RPUSH, LPOP y LRANGE con índices negativos. Mantén compatibles los comandos incorporados antes.

### Contrato observable

El arnés recibe JSON; los valores RESP crudos se escapan dentro de cadenas. El mismo parser y ejecutor deben poder conectarse después a un socket real.

```json
{
  "op": "execute",
  "commands": [
    ["RPUSH", "q", "a", "b"],
    ["LPUSH", "q", "z"],
    ["LRANGE", "q", "0", "-1"]
  ]
}
```

produce:

```json
{ "replies": [":2\r\n", ":3\r\n", "*3\r\n$1\r\nz\r\n$1\r\na\r\n$1\r\nb\r\n"] }
```

Emite JSON compacto con salto final. Una solicitud inválida deja stdout vacío, escribe `error` en stderr y termina con código distinto de cero.

### Implementación

Separa el parser incremental de RESP, el despacho de comandos, el almacén y la serialización. Los tamaños RESP cuentan bytes. Cada cliente necesita su propio buffer y estado transaccional; el diccionario de datos no debe guardar una respuesta a medio construir.

Prueba fragmentación en cualquier byte, valores nulos, aridad incorrecta y comandos en distintas mayúsculas. Cuando intervenga el tiempo, usa exclusivamente el reloj recibido por el arnés.

### Criterios de aceptación

- El ejemplo produce la respuesta exacta.
- Un comando fallido no corrompe datos.
- Las colecciones y snapshots tienen orden determinista.
