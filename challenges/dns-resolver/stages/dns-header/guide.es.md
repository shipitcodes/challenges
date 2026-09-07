## Cabecera DNS

Empaqueta identificador, flags y contadores de sección en orden de red. Conserva las capacidades de las etapas anteriores.

### Contrato observable

El arnés usa JSON y representa paquetes DNS como hexadecimal minúsculo. Las consultas de red se modelan con respuestas proporcionadas en la solicitud para que la evaluación sea determinista.

```json
{
  "op": "encode-header",
  "id": 4660,
  "flags": 256,
  "qd": 1,
  "an": 0,
  "ns": 0,
  "ar": 0
}
```

debe producir exactamente:

```json
{ "hex": "123401000001000000000000" }
```

La salida es JSON compacto y termina con un salto de línea. Una entrada inválida deja stdout vacío, escribe un diagnóstico con `error` en stderr y termina con código distinto de cero.

### Implementación

Separa codificación, validación y recorrido. Comprueba cada longitud antes de avanzar el cursor, interpreta enteros en orden de red y limita cualquier seguimiento de punteros o referencias. Los fixtures sustituyen únicamente el transporte: la lógica debe poder reutilizarse después con UDP real.

Prueba también paquetes truncados, etiquetas demasiado largas, offsets fuera de rango y ciclos. No uses el resolver DNS del sistema para resolver el mecanismo central de esta etapa.

### Criterios de aceptación

- El ejemplo coincide byte por byte.
- Los datos mal formados fallan de manera controlada.
- El orden de registros y resultados es determinista.
