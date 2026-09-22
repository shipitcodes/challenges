## Recepción de datos JSON en peticiones POST

En las APIs REST modernas, los clientes envían datos estructurados en formato JSON dentro del cuerpo de peticiones POST o PUT. En esta etapa validarás el tipo de contenido y deserializarás el cuerpo de forma segura.

### Modelo mental: Validación de Content-Type y parseo robusto

No basta con recibir texto:

1. Se debe comprobar que la cabecera declare `Content-Type: application/json`. Si el cliente envía `text/plain` o cualquier otro tipo, la petición debe rechazarse.
2. El cuerpo debe ser un documento JSON válido. Si está vacío, truncado o contiene errores de sintaxis, se debe abortar con un error controlado.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "json-body"`, `contentType` y la cadena `body`. Deserializar el JSON y emitir el objeto o arreglo resultante en el campo `value`.

#### Formato de Entrada

```json
{
  "op": "json-body",
  "contentType": "application/json",
  "body": "{\"name\":\"Ana\"}"
}
```

#### Formato de Salida

```json
{
  "value": {
    "name": "Ana"
  }
}
```

### Qué debes hacer paso a paso

1. **Valida la cabecera `contentType`**:
   - Debe ser exactamente `"application/json"`.
   - Si es diferente (ej. `"text/plain"`) o está ausente, escribe `error` en stderr y sal con código 1.
2. **Valida el cuerpo**:
   - Si `body` está vacío o solo contiene espacios, emite `error` en stderr y sal con código 1.
3. **Parseo seguro de JSON**:
   - Intenta deserializar `body` con el parser de tu lenguaje.
   - Si la cadena JSON está malformada (ej. `"{\"unclosed"`), captura la excepción, emite `error` en stderr y sal con código 1.
4. **Emite la salida**:
   - Envuelve el valor parseado en `{"value": <objeto_o_arreglo>}` y emítelo en stdout.

### Criterios de aceptación

- ✅ Deserializa objetos, arreglos y tipos primitivos válidos en JSON.
- ✅ Exige `Content-Type: application/json`.
- ✅ Falla con código 1 y `error` en stderr ante JSON malformado o cuerpo vacío.
