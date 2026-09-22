## Asignación en el Heap y Alineación de Memoria

El recolector de basura (Garbage Collector o GC) gestiona un bloque contiguo de memoria llamado **Heap**. En esta etapa construirás el asignador básico (_bump allocator_) que reserva memoria contigua y respeta la alineación de palabras.

### Modelo mental: Alineación y puntero de asignación

- **Alineación de memoria (`alignment`)**: La CPU accede a la memoria de forma más eficiente cuando las direcciones son múltiplos de la palabra del procesador (por ejemplo, 8 bytes). Si un objeto solicita 5 bytes y la alineación es 8, se deben reservar 8 bytes:
  `tamañoAlineado = Math.ceil(solicitud / alignment) * alignment`
- **Asignación secuencial**: El puntero comienza en el byte `0`. Cada petición asigna `[inicio, tamañoAlineado]` y avanza el puntero.
- **Espacio libre**: El remanente entre el puntero final y la capacidad total del heap (`heapBytes`) constituye el bloque libre restante `[[inicioLibre, bytesLibres]]`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "allocate"`, el tamaño total `heapBytes`, una lista de peticiones en bytes `requests` y la `alignment`. Devolver los bloques asignados en `blocks` y el bloque remanente en `free`.

#### Formato de Entrada

```json
{
  "op": "allocate",
  "heapBytes": 32,
  "requests": [5, 8],
  "alignment": 8
}
```

#### Formato de Salida

```json
{
  "blocks": [
    [0, 8],
    [8, 8]
  ],
  "free": [[16, 16]]
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Verifica que `op === "allocate"` y que los campos numéricos sean positivos.
2. **Asigna cada petición en orden**:
   - Inicializa `currentOffset = 0` y `blocks = []`.
   - Para cada petición en `requests`:
     - Calcula el tamaño alineado hacia arriba como múltiplo de `alignment`.
     - Si `currentOffset + tamañoAlineado > heapBytes`: la memoria del heap es insuficiente, emite `error` en stderr y sal con código 1.
     - Agrega `[currentOffset, tamañoAlineado]` a `blocks`.
     - Avanza `currentOffset += tamañoAlineado`.
3. **Calcula el bloque libre restante**:
   - Si `currentOffset < heapBytes`: `free = [[currentOffset, heapBytes - currentOffset]]`.
   - Si se consumió exactamente todo el heap: `free = []`.
4. **Emite la salida**: Escribe `{"blocks": blocks, "free": free}` en stdout.

### Criterios de aceptación

- ✅ Redondea hacia arriba cada petición al siguiente múltiplo de `alignment`.
- ✅ Asigna direcciones continuas desde el desplazamiento 0.
- ✅ Reporta con exactitud el bloque de memoria restante en `free`.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
