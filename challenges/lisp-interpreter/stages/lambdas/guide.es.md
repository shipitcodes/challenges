## Funciones Anónimas de Primera Clase: lambda

La forma especial `lambda` crea funciones de primera clase que pueden almacenarse en variables, pasarse como argumentos y ejecutarse invocándolas directamente.

### Modelo mental: La estructura de una función Lambda

`(lambda (x y) (+ x y))`:

- Parámetros: `["x", "y"]`.
- Cuerpo: Expresión o lista de expresiones a evaluar.
- Al invocarse con argumentos `(5, 10)`:
  - Se crea un nuevo entorno local hijo.
  - Se ligan los parámetros con los argumentos recibidos: `{ x: 5, y: 10 }`.
  - Se evalúa el cuerpo en ese entorno hijo y se devuelve el resultado.

### Tu objetivo en esta etapa

Soportar la definición e invocación inmediata de funciones `lambda`.

#### Formato de Entrada

```json
{
  "op": "eval",
  "source": "((lambda (x) (* x x)) 5)"
}
```

#### Formato de Salida

```json
{
  "value": 25
}
```

### Qué debes hacer paso a paso

1. **Reconoce `lambda`**:
   - Devuelve un objeto función que contenga la lista de parámetros y el cuerpo.
2. **Invocación de función**:
   - Si el primer elemento de una lista evaluada es una función:
     - Evalúa los argumentos restantes.
     - Crea un nuevo marco de entorno con los parámetros asignados a los argumentos.
     - Evalúa el cuerpo de la función dentro de ese nuevo marco.
3. **Emite la salida**: Escribe `{"value": resultado}` en stdout.

### Criterios de aceptación

- ✅ Crea y ejecuta funciones anónimas `lambda`.
- ✅ Soporta invocación directa inmediata como primer elemento de una lista.
