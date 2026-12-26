**Solo lectura · 2 minutos.** Aquí no tienes que programar ni enviar pruebas. Empezarás a escribir código en la siguiente etapa.

## ¿Quién corrige el archivo?

Imagina que le dices a un chatbot que la función `add` de `calc.{{extension}}` resta en lugar de sumar. Puede sugerirte que cambies un signo. Cuando cierras la conversación, el archivo sigue igual.

Un **agente de código** puede hacer ese cambio si le das acceso al archivo. El modelo propone qué acción tomar. El programa que lo rodea decide si la permite, la ejecuta y le cuenta al modelo qué ocurrió.

Esa distinción importa. Si el modelo pide abrir un archivo que no existe, ¿quién lo descubre? Tu programa. El modelo solo se entera cuando recibe el resultado.

## ¿Qué hace un gateway de IA?

Los modelos pueden estar alojados en servicios distintos. Un **gateway** es un intermediario que ofrece una misma puerta de entrada a varios de ellos. Tu agente indica qué modelo quiere consultar y el gateway se encarga de dirigirle la petición y devolver la respuesta.

En este proyecto, OpenRouter cumple ese papel. Durante las pruebas usarás un simulador local, así que puedes terminar el proyecto sin cuenta ni créditos.

## Qué vas a construir

Crearás un agente en {{language}} que reciba una tarea en la terminal y pueda leer y editar archivos. Tú decidirás qué herramientas tiene a su alcance y cuándo debe detenerse.

Selecciona **Marcar como leída y continuar** para empezar con tu primera tarea.
