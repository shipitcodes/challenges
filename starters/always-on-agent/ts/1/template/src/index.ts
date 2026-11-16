// Punto de entrada de butler, tu agente siempre activo.
//
// Se ejecuta como `butler <orden> [argumentos]`: el arnés de pruebas pone este
// archivo en el PATH con ese nombre y lo lanza dentro de un workspace
// temporal. Todo el estado vive en el directorio BUTLER_HOME. Sigue la guía
// de la etapa en la que estés.
//
// Usa solo lo que incluye Node.js (por ejemplo fetch, node:fs, node:path y
// process). No necesitas instalar dependencias.

const args = process.argv.slice(2); // por ejemplo ["ingest", "chat", "m1"]
void args;
console.error("error: implementa butler siguiendo la guía de la etapa actual");
process.exitCode = 1;
