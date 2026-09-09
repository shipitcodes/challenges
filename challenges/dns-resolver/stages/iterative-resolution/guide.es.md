## Resolución Iterativa y Selección de Siguiente Salto (Next-Hop)

Un resolver iterativo no delega en otros la consulta completa: si un servidor DNS no conoce la respuesta final, devuelve registros NS (_Authority_) indicando qué servidores podrían saberla, junto con registros A (_Glue Records_ en _Additional_) con las IPs de esos servidores.

### Modelo mental: Enlazar Authority con Additional

Cuando el resolver recibe una respuesta intermedia:

1. Inspecciona la sección `authority` buscando un registro de tipo `NS` (servidor de nombres).
2. Obtiene el nombre del servidor en `target` (ej. `"a.iana-servers.net"`).
3. Busca en la sección `additional` un registro de tipo `A` cuyo `name` coincida con ese `target`.
4. La dirección IP encontrada (`address`) es el siguiente salto (`server`) al que enviar la consulta `query`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "next-hop"`, la consulta `query`, y los arreglos `authority` y `additional`. Determinar la IP del siguiente servidor.

#### Formato de Entrada

```json
{
  "op": "next-hop",
  "query": "www.example.com",
  "authority": [
    { "type": "NS", "name": "example.com", "target": "a.iana-servers.net" }
  ],
  "additional": [
    { "type": "A", "name": "a.iana-servers.net", "address": "199.43.135.53" }
  ]
}
```

#### Formato de Salida

```json
{
  "server": "199.43.135.53",
  "query": "www.example.com"
}
```

### Qué debes hacer paso a paso

1. **Localiza el servidor NS objetivo**: Encuentra el primer registro en `authority` con `type === "NS"`. Toma su campo `target`.
2. **Localiza la IP en Additional (Glue Record)**: Encuentra el registro en `additional` con `type === "A"` y cuyo campo `name` coincida con el `target` obtenido.
3. **Genera la salida**: Devuelve el objeto con `server` (la dirección IP) y `query` (la consulta original).

### Criterios de aceptación

- ✅ Asocia correctamente el servidor NS de Authority con su registro Glue en Additional.
- ✅ Conserva la consulta original sin alteraciones.
