## Alternancia y Ramificación: Operador Pipe (|)

El operador `|` permite especificar ramas alternativas (como `cat|dog`). Coincide si cualquiera de las ramas separadas por el pipe tiene éxito.

### Modelo mental: Evaluación de ramas ordenadas

Al encontrar `ramaA|ramaB`:

1. Se intenta cotejar `ramaA` en la posición actual.
2. Si `ramaA` coincide, se toma esa bifurcación.
3. Si `ramaA` no coincide, se retrocede al punto de inicio y se intenta `ramaB`.

### Tu objetivo en esta etapa

Soportar alternancia con `|` en `op: "search"`.

#### Formato de Entrada

```json
{
  "op": "search",
  "pattern": "cat|dog",
  "text": "a dog"
}
```

#### Formato de Salida

```json
{
  "matched": true,
  "span": [2, 5]
}
```

### Qué debes hacer paso a paso

1. **Divide el patrón en alternativas**: Divide el patrón en las opciones separadas por `|` (fuera de grupos).
2. **Prueba cada rama en orden**: Para cada rama, ejecuta el motor de cotejo; si una rama tiene éxito, devuelve la coincidencia.
3. **Emite la salida**: Escribe el JSON en stdout.

### Criterios de aceptación

- ✅ Coincide con cualquiera de las opciones separadas por `|`.
- ✅ Reporta el `span` correspondiente a la rama que coincidió.
