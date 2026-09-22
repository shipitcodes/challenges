## Recolección generacional: primero alcanzabilidad, después edad

Ya tienes un recorrido de raíces y una fase de marcado. Ahora separa los objetos jóvenes de los viejos: una colección menor puede liberar únicamente jóvenes inalcanzables.

### Contrato

Lee un documento JSON con `op: "minor-gc"`, `young: [[id, age], ...]`, `roots: [id, ...]` y `oldRefs: [[oldId, youngId], ...]`. Los identificadores son enteros únicos en `young`; las edades son enteros no negativos. En esta etapa los jóvenes no tienen referencias entre sí: son alcanzables si aparecen en `roots` o como destino de `oldRefs`.

La edad de entrada cuenta ciclos ya sobrevividos. Incrementa la edad de cada superviviente una vez; promuévelo cuando la edad resultante sea al menos 2. Los jóvenes alcanzables que aún no se promueven permanecen en el vivero: no aparecen en `collected`. La edad nunca vuelve alcanzable un objeto sin referencias.

Devuelve `promoted` y `collected` en el orden de `young`. `remembered` contiene los identificadores de origen de `oldRefs`, sin duplicados y en orden de primera aparición. Esta lista describe el conjunto recordado examinado durante el ciclo, antes de limpiar referencias tras promover objetos.

### Ejemplo

```json
{
  "op": "minor-gc",
  "young": [
    [1, 1],
    [2, 3],
    [3, 0]
  ],
  "oldRefs": [[10, 2]],
  "roots": [1]
}
```

```json
{ "promoted": [1, 2], "collected": [3], "remembered": [10] }
```

### Cómo avanzar

Reutiliza la distinción entre alcanzable e inalcanzable de la etapa de marcado. Clasifica primero los objetos y actualiza edades únicamente entre los supervivientes. Prueba un objeto raíz de edad cero, uno inalcanzable de edad alta y dos referencias desde el mismo objeto viejo.

### Errores y aceptación

Rechaza campos ausentes, tipos incorrectos, identificadores jóvenes duplicados y edades negativas: stdout vacío, diagnóstico que contenga `error` en stderr y código 1. Una entrada válida termina con código 0 y un JSON compacto seguido de salto de línea. Ningún objeto raíz puede aparecer en `collected`.
