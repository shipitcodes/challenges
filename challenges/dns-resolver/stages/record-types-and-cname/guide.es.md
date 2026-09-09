## Tipos de Registro y Cadenas CNAME

Un registro CNAME (_Canonical Name_) es un alias que apunta a otro nombre de dominio. El resolver debe seguir la cadena de alias hasta encontrar el nombre canónico final y sus direcciones IP asociadas.

### Modelo mental: Seguir la cadena de alias

Si se consulta `"www.example.test"` y la respuesta contiene:

1. `CNAME: www.example.test -> origin.example.test`
2. `A: origin.example.test -> 192.0.2.10`
   El resolver detecta que `origin.example.test` es el nombre canónico (`canonical`) y recopila las direcciones IP asociadas en `addresses`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "resolve-chain"`, el nombre `name` consultado y la lista de registros `answers`. Devolver el nombre canónico y las direcciones IP resultantes.

#### Formato de Entrada

```json
{
  "op": "resolve-chain",
  "name": "www.example.test",
  "answers": [
    {
      "type": "CNAME",
      "name": "www.example.test",
      "target": "origin.example.test"
    },
    { "type": "A", "name": "origin.example.test", "address": "192.0.2.10" }
  ]
}
```

#### Formato de Salida

```json
{
  "canonical": "origin.example.test",
  "addresses": ["192.0.2.10"]
}
```

### Qué debes hacer paso a paso

1. **Rastrea la cadena de alias**:
   - Inicializa `current = name`.
   - Busca si hay algún registro CNAME cuyo `name` sea `current`.
   - Si existe, actualiza `current = target` y repite el proceso hasta que no haya más CNAMEs.
   - `canonical` es el último nombre alcanzado.
2. **Recolecta direcciones IP**:
   - Busca todos los registros de tipo `A` cuyo `name` coincida con `canonical`.
   - Extrae sus campos `address` en la lista `addresses`.
3. **Emite la salida**: Escribe `{"canonical": canonical, "addresses": addresses}` en stdout.

### Criterios de aceptación

- ✅ Sigue alias CNAME simples y encadenados.
- ✅ Asocia correctamente los registros A al nombre canónico final.
