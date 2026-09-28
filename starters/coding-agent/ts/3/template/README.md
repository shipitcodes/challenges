# {{project_name}}

Plantilla de Shipcode para `{{challenge_slug}}` en ts.

## Preparación

Necesitas Node.js 22.18 o posterior y la CLI de Shipcode. Trabaja desde la raíz de esta carpeta.
El punto de entrada es `src/index.ts`; `shipcode.yml` contiene el comando de ejecución.
No necesitas una API key para las pruebas: reciben un workspace en memoria y turnos de modelo inyectados.

## Primera ejecución

```sh
printf '%s\n' '{"op":"read_file","workspace":{"hello.txt":"hola"},"path":"hello.txt"}' | node src/index.ts
```

La plantilla todavía no implementa herramientas: debe terminar con código 1 y
un mensaje `error: implementa...` en stderr. Implementa únicamente la siguiente
capacidad que indique la guía. Lee un documento JSON desde stdin hasta EOF;
escribe un JSON compacto y salto final en stdout. Reserva stderr para errores.

```sh
shipcode test
shipcode submit
```

Conserva las operaciones de etapas anteriores. La integración con un proveedor
real es un paso separado: nunca pongas credenciales en código ni las uses en
las pruebas deterministas.
