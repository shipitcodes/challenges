## CNAME y tipos comunes

Decodifica A, AAAA, NS, MX, TXT y sigue CNAME con un límite de saltos. Conserva las capacidades de las etapas anteriores.

### Contrato observable

El arnés usa JSON y representa paquetes DNS como hexadecimal minúsculo. Las consultas de red se modelan con respuestas proporcionadas en la solicitud para que la evaluación sea determinista.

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

debe producir exactamente:

```json
{ "canonical": "origin.example.test", "addresses": ["192.0.2.10"] }
```

La salida es JSON compacto y termina con un salto de línea. Una entrada inválida deja stdout vacío, escribe un diagnóstico con `error` en stderr y termina con código distinto de cero.

### Implementación

Separa codificación, validación y recorrido. Comprueba cada longitud antes de avanzar el cursor, interpreta enteros en orden de red y limita cualquier seguimiento de punteros o referencias. Los fixtures sustituyen únicamente el transporte: la lógica debe poder reutilizarse después con UDP real.

Prueba también paquetes truncados, etiquetas demasiado largas, offsets fuera de rango y ciclos. No uses el resolver DNS del sistema para resolver el mecanismo central de esta etapa.

### Criterios de aceptación

- El ejemplo coincide byte por byte.
- Los datos mal formados fallan de manera controlada.
- El orden de registros y resultados es determinista.
