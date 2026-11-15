## Un heap propio

En este proyecto construyes el gestor de memoria de una máquina virtual de juguete: su heap, su asignador y, etapa por etapa, un recolector de basura que marca, barre, reutiliza memoria, se dispara solo, separa generaciones y compacta. Todo ocurre sobre **un solo heap**: un arreglo de bytes que reservas una vez, donde cada objeto tiene cabecera y vive en una dirección exacta. Como todos los lenguajes usan la misma disposición, el mismo programa imprime las mismas direcciones en C, C++ y Rust.

En esta primera etapa reservas el heap, colocas objetos en él e imprimes lo que contiene.

## Cómo se ejecuta tu programa

Tu programa lee por la entrada estándar un **programa completo de la VM**: una instrucción por línea. Trabaja en dos fases:

1. **Validación.** Lee y valida todas las líneas antes de ejecutar nada. Si alguna línea es inválida, no imprimas nada en stdout, escribe `error: line N: <mensaje>` en stderr (donde `N` es el número de línea en la entrada, empezando en 1 y contando líneas vacías y comentarios) y termina con código 1.
2. **Ejecución.** Ejecuta las instrucciones en orden. Las instrucciones de inspección escriben líneas en stdout. Si una instrucción falla al ejecutarse (por ejemplo, por falta de memoria), detente: lo que ya imprimiste se queda en stdout, escribe `error: line N: <mensaje>` en stderr y termina con código 1. Si todas las instrucciones se ejecutan, termina con código 0.

Reglas del texto:

- Las líneas terminan en `\n` (a la última le puede faltar). Los tokens se separan con uno o más espacios o tabuladores; los espacios al inicio y al final no importan.
- Se ignoran las líneas vacías y las líneas cuyo primer token empieza con `#`.
- Cada línea de salida termina en `\n`. Los números se imprimen en decimal, sin ceros a la izquierda.

La plantilla sin terminar lee la entrada y siempre termina con `error: implementa ...` y código 1: todas las pruebas fallan hasta que implementes esta etapa.

## El heap y los registros

La primera instrucción del programa debe ser `heap <bytes>`, y aparece una sola vez. El tamaño es un múltiplo de 8 entre 16 y 1048576. Reserva un arreglo de esa cantidad de bytes; una **dirección** es un desplazamiento en bytes dentro de él y se escribe `@<desplazamiento>` (`@0` es el primer byte). Etapas posteriores agregan opciones `nombre=valor` después del tamaño; mientras tanto puedes tratar cualquier token extra como error.

La VM tiene ocho registros, de `r0` a `r7`. Cada uno guarda un valor: `nil` (todos empiezan así), un entero o una **referencia** a un objeto.

## Objetos y su tamaño

Cada objeto empieza con una **cabecera de 8 bytes** (una palabra) seguida de su contenido. Las asignaciones siempre miden un múltiplo de 8, así que todas las direcciones también.

| Instrucción          | Crea                                                                                                               | Tamaño                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `new <reg> <layout>` | un **registro** cuyos campos describe `layout`: de 1 a 16 letras, `p` (puntero) o `i` (entero)                     | $8 + 8 \cdot \text{campos}$                     |
| `str <reg> <texto>`  | una **cadena** con los bytes de `texto`: de 1 a 255 caracteres ASCII entre `!` (33) y `~` (126), excepto `"` y `\` | $8 + 8 \cdot \lceil \text{longitud} / 8 \rceil$ |

Cada campo ocupa una palabra de 8 bytes. Los campos puntero empiezan en `nil` y los enteros en `0`. Una cadena reserva palabras completas: `"hi"` (2 bytes) ocupa 16 y `"ninechars"` (9 bytes) ocupa 24.

$$
\text{tamaño}(\texttt{"ninechars"}) = 8 + 8 \cdot \left\lceil \tfrac{9}{8} \right\rceil = 24
$$

El registro destino recibe la referencia al objeto nuevo. Lo que tenía antes simplemente se sobrescribe: mientras no haya recolector, nunca se libera nada.

## Política de asignación

La memoria libre forma una **lista de libres** ordenada por dirección. Al reservar el heap, la lista tiene un solo bloque que cubre todo el arreglo. Para asignar $S$ bytes:

1. Toma el **primer** bloque libre (el de dirección más baja) cuyo tamaño sea al menos $S$ (_primer ajuste_).
2. El objeto empieza al inicio de ese bloque.
3. Si el bloque era más grande, el resto sigue libre y empieza justo después del objeto.
4. Si ningún bloque alcanza, la ejecución se detiene con `error: line N: out of memory`.

En esta etapa nada se libera, así que la lista de libres tiene a lo sumo un bloque y los objetos quedan uno tras otro. Puedes empezar con un puntero que solo avanza, pero la regla anterior es el contrato; empieza a importar cuando el recolector libere memoria.

En el resto del proyecto usamos el término [heap](https://sourceware.org/glibc/wiki/MallocInternals "glibc describe su heap como bloques con cabecera de tamaño y listas de libres; el nuestro es una versión simplificada") en el mismo sentido que los asignadores tipo `malloc`: bloques con cabecera que se pueden recorrer uno tras otro.

## Instrucciones de inspección

`print <reg>` imprime el registro:

```text
r1 = nil
r2 = 42
r0 = @0 record 24 [nil, 0]
r3 = @24 string 16 "gc"
```

Un objeto se describe como `@<dirección> <tipo> <tamaño>` seguido de su contenido: un registro lista sus campos entre corchetes separados por `, ` (`nil`, `@<dirección>` para una referencia, o el entero); una cadena muestra su texto entre comillas dobles. En esta etapa los registros solo guardan `nil` o referencias; los enteros aparecen en la siguiente.

`walk` recorre el heap en orden de dirección. La primera línea es `walk: used=<bytes usados>/<tamaño del heap>` y cada bloque sigue con dos espacios de sangría: los objetos usan la descripción anterior y los bloques libres se imprimen como `@<dirección> free <tamaño>`. Los bloques cubren todo el heap sin huecos.

## Ejemplo completo

```text
heap 256
new r0 p
new r1 iii
new r2 pipi
str r3 gc
walk
print r2
print r3
```

```text
walk: used=104/256
  @0 record 16 [nil]
  @16 record 32 [0, 0, 0]
  @48 record 40 [nil, 0, nil, 0]
  @88 string 16 "gc"
  @104 free 152
r2 = @48 record 40 [nil, 0, nil, 0]
r3 = @88 string 16 "gc"
```

La falta de memoria conserva la salida anterior:

```text
heap 88
new r0 pip
new r1 pip
walk
new r2 pip
print r2
```

```text
walk: used=64/88
  @0 record 32 [nil, 0, nil]
  @32 record 32 [nil, 0, nil]
  @64 free 24
error: line 5: out of memory
```

La última línea va a stderr y el código de salida es 1. El bloque libre tiene 24 bytes y el registro necesita 32.

## Errores de validación

Una línea es inválida, y no se ejecuta nada, cuando:

- la primera instrucción no es `heap`, o `heap` aparece otra vez;
- el tamaño del heap no es múltiplo de 8 o está fuera de 16–1048576;
- la instrucción no existe o tiene un número incorrecto de operandos;
- un registro no es `r0`–`r7`;
- un layout está vacío, tiene más de 16 letras o una letra distinta de `p`/`i`;
- un texto tiene más de 255 caracteres o contiene un carácter no permitido.

El mensaje después de `error: line N:` es libre; las pruebas solo revisan ese prefijo. Los errores de ejecución, en cambio, tienen mensajes exactos: en esta etapa, `out of memory`.

## Cómo implementarlo

- [Lee la entrada completa](ref:read-input "Lee la entrada estándar hasta el fin de archivo") y analízala en una lista de instrucciones (cada una con su número de línea) antes de reservar el heap. Así un error de sintaxis nunca produce salida parcial.
- Reserva el heap como un solo [búfer de bytes en cero](ref:byte-array "Un bloque contiguo de bytes que empieza en cero") (`calloc` en C, `std::vector<std::uint8_t>` en C++, `vec![0u8; n]` en Rust). Los objetos, cabeceras y campos deben vivir dentro de él: la siguiente etapa los vuelve a leer palabra por palabra.
- Guarda desde ya el tamaño del objeto en su cabecera. Con el tamaño puedes avanzar de un bloque al siguiente (`dirección += tamaño`), que es todo lo que necesita `walk`. Los bits exactos de la cabecera llegan en la siguiente etapa.
- Por ahora lleva aparte una lista o tabla de bloques libres; solo necesita cubrir el final del heap.

## Cómo probar localmente

Compila con el comando `build` de `shipcode.yml` y envía un programa por stdin:

```sh
printf 'heap 64\nnew r0 pi\nprint r0\nprint r1\nwalk\n' | ./.shipcode/app
echo "exit=$?"
```

Después ejecuta `shipcode test`. Cada etapa posterior vuelve a ejecutar estas pruebas, así que mantenlas pasando.

## Pistas de depuración

- **Direcciones desfasadas por 8:** olvidaste la cabecera, o una cadena usó su longitud exacta en vez de redondear a palabras completas.
- **Aparece salida antes de un error de sintaxis:** estás ejecutando mientras analizas; valida todo primero.
- **Número de línea incorrecto:** cuenta también las líneas vacías y los comentarios.
- **`walk` omite el bloque libre final o imprime uno de tamaño cero:** después de un ajuste exacto ya no queda bloque libre.

## Criterios de aceptación

- El primer objeto va a `@0` y el resto del heap aparece como un bloque libre.
- Los objetos consecutivos quedan contiguos según su tamaño.
- Los tamaños de cadena se redondean a un múltiplo de 8.
- Un registro de 16 campos ocupa 136 bytes.
- Cuando las asignaciones llenan el heap exacto, `walk` no muestra bloque libre.
- Sobrescribir un registro no libera nada.
- La falta de memoria detiene la ejecución con `error: line N: out of memory`, código 1, y conserva la salida previa.
- Se ignoran comentarios, líneas vacías, tabuladores y espacios repetidos.
- Un error de sintaxis en una línea posterior no produce ninguna salida.
- Se rechazan con `error: line N:` los programas con un heap que no es múltiplo de 8, sin `heap` al inicio, con un registro fuera de `r0`–`r7`, con 17 campos o con `"` en una cadena.
