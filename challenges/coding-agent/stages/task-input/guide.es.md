## Recibe una tarea

Abre `main.py` en Python o `src/index.ts` en TypeScript. Haz que tu programa acepte **un solo argumento no vacío**. Conserva el texto tal como lo escribió la persona, incluidos los espacios y acentos.

Por ahora basta con validar la entrada. Una tarea válida puede terminar con código `0` sin imprimir nada. En la siguiente etapa la enviarás al modelo.

## Rechaza una entrada incorrecta

Si falta la tarea, está vacía (`""`) o recibes varios argumentos, escribe en stderr una línea que contenga `usage`, deja stdout vacío y termina con código `2`. No contactes al modelo en estos casos.

## Compruébalo

En la raíz del proyecto, elige el comando de tu lenguaje. Las comillas mantienen la tarea en un solo argumento.

```sh
# TypeScript
bun src/index.ts "Revisa el archivo"
# Python
python3 main.py "Revisa el archivo"
```

Repite sin comillas y consulta `echo $?`. Deberías ver `2`. Ejecuta `shipcode test` para verificar la etapa y `shipcode submit` para avanzar.

**Sobre `agent`:** las pruebas crean ese comando dentro de un directorio temporal. Fuera de las pruebas podría ejecutar otro programa de tu equipo. Usa los comandos de arriba para probar tu código directamente.

> [!TIP] Pista para contar los argumentos
>
> En Python, `sys.argv` incluye el nombre del programa. En Bun, `process.argv` incluye el ejecutable y la ruta del archivo. Cuenta solo los argumentos que vienen después.
