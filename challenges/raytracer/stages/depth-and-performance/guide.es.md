## Profundidad y rendimiento

Añade apertura, límite de rebotes y métricas. Esta etapa conserva todo lo construido antes.

### Frontera verificable

El arnés recibe una solicitud JSON por stdin. El fixture representa de forma determinista los archivos, procesos o datos que el mecanismo necesita:

```json
{ "op": "depth-and-performance", "fixture": "representative" }
```

La implementación responde con JSON compacto y salto final:

```json
{ "capability": "depth-and-performance", "status": "ok" }
```

Una solicitud inválida deja stdout vacío, incluye `error` en stderr y termina con código distinto de cero.

### Trabajo técnico

Implementa la capacidad en un módulo independiente del adaptador JSON. Define sus invariantes, valida tamaños y offsets antes de usarlos y conserva el orden observable. El fixture no reemplaza el algoritmo: permite inyectar datos y observar el resultado sin depender del host.

Prueba manualmente el caso vacío, un dato truncado y un fallo a mitad de operación. No delegues el mecanismo central en una biblioteca que ya resuelva el proyecto.

### Aceptación

- La capacidad indicada funciona con el fixture representativo.
- Las capacidades anteriores no retroceden.
- Los errores son controlados y deterministas.
