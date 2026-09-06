## Antes de escribir código

En este proyecto construirás un programa que recibe texto JSON y decide si representa un valor válido. Si es válido, producirá el mismo valor como JSON compacto; si no, explicará el problema. No necesitas saber teoría de compiladores: esta lección te da el mapa antes de avanzar.

> **Esta es una etapa de lectura.** No tienes que ejecutar `shipcode test` ni `shipcode submit`. Cuando termines, usa **Marcar como leída y continuar**.

## Qué es JSON

JSON es texto con reglas precisas. Puede representar siete clases de valores:

- `null`, `true` y `false`;
- números, como `42`, `-3.5` o `6.02e23`;
- cadenas entre comillas dobles, como `"hola"`;
- arrays, como `[1, true, null]`;
- objetos, como `{"nombre":"Ana"}`.

Un documento JSON contiene exactamente **un valor raíz**. Por eso `null` es válido, pero `null true` no lo es: sobran caracteres después del primer valor.

## Qué significa parsear

Parsear no es buscar palabras dentro del texto. Es leer desde una posición, reconocer una estructura completa y avanzar exactamente hasta el carácter siguiente. Imagina un dedo, llamado **cursor**, que empieza al inicio del texto:

1. ignora el espacio en blanco permitido;
2. mira el carácter actual para decidir qué clase de valor comienza;
3. consume todos los caracteres de ese valor;
4. ignora el espacio final;
5. comprueba que llegó al final del documento.

La función principal del parser puede pensarse como una pregunta: «¿qué valor empieza aquí?». Si ve `n`, intenta leer `null`; si ve `"`, lee una cadena; si ve `[`, lee un array. Arrays y objetos vuelven a hacer la misma pregunta para sus elementos, y de ahí nace la recursión.

## Las piezas que construirás

No necesitas hacer todo de una vez. El curso divide el trabajo en seis incrementos:

1. literales y manejo del cursor;
2. números y sus casos límite;
3. cadenas, escapes y Unicode;
4. arrays y la primera recursión;
5. objetos y documentos completos;
6. errores útiles y límites de seguridad.

Cada etapa conserva lo anterior. Cuando llegues a objetos, tu parser ya sabrá leer todos los valores que pueden aparecer dentro de ellos.

## El contrato del proyecto

Tu programa leerá **un documento JSON desde la entrada estándar (stdin)**. Si es válido, escribirá el valor como JSON compacto en **stdout** y terminará con código 0. Si es inválido, dejará stdout vacío, escribirá un mensaje que incluya la palabra `error` en **stderr** y terminará con un código distinto de 0.

Si estos nombres son nuevos:

- **stdin** es el texto que recibe el programa;
- **stdout** es la salida normal, reservada para el resultado;
- **stderr** es la salida de diagnóstico, reservada para errores;
- el **código de salida** es 0 cuando todo salió bien y otro número cuando falló.

## Cómo trabajar sin atascarte

En cada etapa sigue un ciclo pequeño:

1. lee el objetivo y escribe dos o tres ejemplos a mano;
2. implementa el caso válido más sencillo;
3. prueba manualmente un caso válido y uno inválido;
4. revisa los criterios de aceptación;
5. ejecuta las pruebas de esa etapa;
6. corrige un fallo a la vez y registra el avance cuando todo pase.

Los tests describen comportamiento observable, no la forma interna de tu código. Puedes elegir nombres, tipos y archivos que tengan sentido en tu lenguaje. No uses un parser JSON ya hecho: el aprendizaje está precisamente en construirlo. Sí puedes usar estructuras como listas o diccionarios y, al final, un serializador para imprimir el resultado.

## Antes de continuar

Asegúrate de poder explicar con tus palabras:

- por qué debe existir un cursor;
- cuál es la diferencia entre texto de entrada y valor representado;
- por qué `null true` debe fallar;
- qué se escribe en stdout y qué se escribe en stderr.

No hace falta memorizar nada. Puedes volver a esta página cuando una etapa posterior mencione estos conceptos.
