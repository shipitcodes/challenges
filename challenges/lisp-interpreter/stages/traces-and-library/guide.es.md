## Biblioteca Estándar: map, filter y list

Para que el lenguaje sea verdaderamente productivo, debe incluir funciones de orden superior para manipular listas en su biblioteca estándar inicial.

### Modelo mental: Funciones de orden superior sobre listas

- `(list x y z)`: Construye una lista con los elementos dados: `[x, y, z]`.
- `(map fn lst)`: Aplica la función `fn` a cada elemento de la lista `lst` y devuelve la nueva lista resultante.
  - Ejemplo: `(map (lambda (x) (* x 2)) '(1 2 3))` -> `[2, 4, 6]`.

### Tu objetivo en esta etapa

Pre-cargar en el entorno global las funciones estándar `list` y `map`.

#### Formato de Entrada

```json
{
  "op": "eval",
  "source": "(map (lambda (x) (* x 2)) '(1 2 3))"
}
```

#### Formato de Salida

```json
{
  "value": [2, 4, 6]
}
```

### Qué debes hacer paso a paso

1. **Puebla el entorno global con funciones nativas**:
   - `list`: función que toma argumentos y devuelve el arreglo `[...args]`.
   - `map`: función que toma `(fn, lst)`, itera sobre `lst` aplicando `fn` a cada elemento y devuelve el nuevo arreglo.
2. **Evalúa la expresión**: Ejecuta `source` usando el entorno enriquecido.
3. **Emite la salida**: Escribe `{"value": resultado}` en stdout.

### Criterios de aceptación

- ✅ Soporta `list` y `map` de orden superior.
- ✅ Devuelve listas resultantes serializadas en JSON.
