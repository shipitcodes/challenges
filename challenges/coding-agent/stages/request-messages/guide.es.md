## Dale contexto al modelo

Chat Completions recibe una conversación en el campo `messages`. Añádelo junto a `model` en el cuerpo de la petición. Empieza con dos mensajes en este orden:

1. `system` describe el trabajo del agente.
2. `user` contiene la tarea exacta que llegó por la terminal.

## Construye el historial

Cada mensaje es un objeto con `role` y `content`. Para la tarea `Hola`, el segundo mensaje será `{"role":"user","content":"Hola"}`.

En el primer mensaje usa como `content` estas instrucciones exactas, sin salto final:

```text
You are a coding agent. Use the tools to read and edit files in the workspace (the current directory). When you are done, reply with a short summary.
```

El orden de las claves y los espacios de tu JSON no importan: el modelo falso decodifica el cuerpo antes de mostrarlo.

## Verifica el orden

Repite el ejemplo de conexión y cambia `model-requests` por `model-requests messages`. Deben aparecer `request 1: 2 messages`, las instrucciones y la tarea. Todavía puedes ignorar el texto de la respuesta.

> [!TIP] Si se pierden las comillas o los acentos
>
> Construye objetos y usa la biblioteca de JSON de tu lenguaje para serializarlos. Prueba con una tarea que incluya `"` o `ñ`.
