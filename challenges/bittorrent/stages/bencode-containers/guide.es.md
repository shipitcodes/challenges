## Decodificación Bencode: Listas y Diccionarios

Además de escalares, Bencode soporta colecciones anidadas: listas y diccionarios asociativos.

### Modelo mental: Listas y Diccionarios delimitados

- **Listas (`l<elementos>e`)**: Comienzan con `l` minúscula, contienen cualquier combinación de tipos Bencode, y terminan con `e`.
  - Ejemplo: `"li1ei2ee"` -> `[1, 2]`
- **Diccionarios (`d<clave><valor>...e`)**: Comienzan con `d` minúscula, alternan pares de clave (que **siempre** es un string Bencode) y valor (cualquier tipo Bencode), y terminan con `e`.
  - Ejemplo: `"d3:cow3:mooe"` -> `{"cow": "moo"}`

### Tu objetivo en esta etapa

Construir un deserializador Bencode completo y recursivo capaz de procesar listas y diccionarios anidados.

#### Formato de Entrada

```json
{
  "op": "bdecode",
  "data": "d3:cow3:moo4:spamli1ei2eee"
}
```

#### Formato de Salida

```json
{
  "value": {
    "cow": "moo",
    "spam": [1, 2]
  },
  "consumed": 26
}
```

### Qué debes hacer paso a paso

1. **Parser recursivo**: Implementa una función `parseValue(data, offset)` que inspeccione el carácter en `offset`:
   - `'i'`: Parsea entero hasta `'e'`.
   - `'0'-'9'`: Parsea cadena prefijada por longitud.
   - `'l'`: Avanza 1 carácter. En un bucle, mientras el carácter no sea `'e'`, llama recursivamente a `parseValue` y añade el elemento a una lista. Al encontrar `'e'`, consúmela y devuelve la lista.
   - `'d'`: Avanza 1 carácter. Mientras no sea `'e'`, parsea recursivamente la clave (que debe ser una cadena) y el valor asociado, asignándolos a un objeto. Al encontrar `'e'`, consúmela y devuelve el objeto.
2. **Emite la salida**: Escribe el valor deserializado y los caracteres totales consumidos en stdout.

### Criterios de aceptación

- ✅ Deserializa estructuras compuestas anidadas de forma arbitraria.
- ✅ Asocia correctamente claves y valores en diccionarios.
