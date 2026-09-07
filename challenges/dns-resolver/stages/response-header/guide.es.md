## Validación de respuesta

Valida identificador, bit QR, código de respuesta y truncamiento antes de leer secciones. Conserva las capacidades de las etapas anteriores.

### Contrato observable

El arnés usa JSON y representa paquetes DNS como hexadecimal minúsculo. Las consultas de red se modelan con respuestas proporcionadas en la solicitud para que la evaluación sea determinista.

```json
{ "op": "decode-header", "hex": "123481800001000100000000" }
```

debe producir exactamente:

```json
{
  "id": 4660,
  "response": true,
  "truncated": false,
  "rcode": 0,
  "counts": { "question": 1, "answer": 1, "authority": 0, "additional": 0 }
}
```

La salida es JSON compacto y termina con un salto de línea. Una entrada inválida deja stdout vacío, escribe un diagnóstico con `error` en stderr y termina con código distinto de cero.

### Implementación

Separa codificación, validación y recorrido. Comprueba cada longitud antes de avanzar el cursor, interpreta enteros en orden de red y limita cualquier seguimiento de punteros o referencias. Los fixtures sustituyen únicamente el transporte: la lógica debe poder reutilizarse después con UDP real.

Prueba también paquetes truncados, etiquetas demasiado largas, offsets fuera de rango y ciclos. No uses el resolver DNS del sistema para resolver el mecanismo central de esta etapa.

### Criterios de aceptación

- El ejemplo coincide byte por byte.
- Los datos mal formados fallan de manera controlada.
- El orden de registros y resultados es determinista.
