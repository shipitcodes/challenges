// Punto de entrada de tu agente de código.
//
// Se ejecuta como `agent "<tarea>"`: el arnés de pruebas pone este archivo en
// el PATH con ese nombre y lo lanza dentro de un workspace temporal, que es el
// directorio actual. Sigue la guía de la etapa en la que estés.
//
// Usa solo lo que incluye Bun (por ejemplo fetch, node:fs, node:path y
// process). No necesitas instalar dependencias.

const taskArgs = process.argv.slice(2); // argumentos de `agent`
void taskArgs;
console.error(
  "error: implementa el agente siguiendo la guía de la etapa actual",
);
process.exitCode = 1;
