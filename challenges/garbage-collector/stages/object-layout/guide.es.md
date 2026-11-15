## La cabecera sabe dónde están los punteros

Ya tienes un heap que coloca registros y cadenas en direcciones exactas. Ahora les das a los objetos una representación binaria precisa: una palabra de cabecera que describe al objeto y campos que guardan valores reales en los bytes del heap. Estos metadatos son los que más adelante le permitirán al recolector distinguir qué palabras son punteros y cuáles son solo números.

También agregas las instrucciones que mueven valores: `mov` (hacia registros), `store` (hacia campos) y `peek` (para leer una palabra del heap).

## Las palabras son little-endian

El heap sigue siendo un arreglo de bytes. Una **palabra** son 8 bytes consecutivos que empiezan en un múltiplo de 8, leídos como un entero sin signo de 64 bits en orden [little-endian](ref:le-bytes "Convierte entre 8 bytes y un entero de 64 bits, primero el byte menos significativo"): el byte de la dirección más baja es el menos significativo. Escribe las palabras explícitamente en ese orden (con desplazamientos o con las conversiones estándar); no dependas del orden de bytes de tu máquina.

## La palabra de cabecera

Cada objeto empieza con una palabra de cabecera en su dirección:

![Bits de la cabecera: tamaño en 0-23, tipo en 24-31, cantidad en 32-39, mapa de punteros en 40-55, marca en 56, edad en 57-59 y cero en 60-63](assets/header-word.svg "La palabra de cabecera, del bit 63 a la izquierda al bit 0 a la derecha")

| Bits  | Campo            | Contenido                                                                     |
| ----- | ---------------- | ----------------------------------------------------------------------------- |
| 0–23  | tamaño (size)    | tamaño total del bloque en bytes, con la cabecera incluida                    |
| 24–31 | tipo (kind)      | `1` = registro, `2` = cadena                                                  |
| 32–39 | cantidad (count) | registro: número de campos; cadena: longitud en bytes                         |
| 40–55 | mapa de punteros | el bit $40 + i$ vale `1` cuando el campo $i$ es puntero (`p`); `0` en cadenas |
| 56    | marca (mark)     | siempre `0` fuera de una recolección (la usa la etapa de marcado)             |
| 57–59 | edad (age)       | `0` por ahora (la usa la etapa generacional)                                  |
| 60–63 | —                | siempre `0`                                                                   |

$$
\text{cabecera} = \text{tamaño} + 2^{24} \cdot \text{tipo} + 2^{32} \cdot \text{cantidad} + 2^{40} \cdot \text{mapa} + 2^{56} \cdot \text{marca} + 2^{57} \cdot \text{edad}
$$

Para `new r0 pip`: tamaño 32 (`0x20`), tipo 1, cantidad 3, mapa `101` en binario (los campos 0 y 2 son punteros). La palabra es `0000050301000020`.

## Campos y cadenas en el heap

- El campo $i$ de un registro es la palabra en $\text{dirección} + 8 + 8i$.
- Un campo entero guarda el valor en [complemento a dos](ref:twos-complement "Cómo los enteros con signo usan los mismos 64 bits") de 64 bits: `-1` es `ffffffffffffffff`.
- Un campo puntero guarda la dirección del objeto destino. `nil` es la palabra con todos los bits en uno, `ffffffffffffffff`; nunca puede ser la dirección de un objeto porque el heap tiene a lo sumo 1048576 bytes.
- Una cadena guarda su byte $k$ en $\text{dirección} + 8 + k$. El relleno hasta el final del bloque vale `0`.

## Instrucciones nuevas

`mov <reg> <origen>` copia un valor a un registro. El origen puede ser otro registro, un campo `rS.k`, un entero literal o `nil`. Leer un campo da `nil` o una referencia si el campo es puntero, y un entero en otro caso.

`store <reg>.<k> <origen>` escribe el campo `k` del objeto de ese registro. El origen puede ser un registro, un entero literal o `nil` (no otro campo). Un campo puntero solo acepta `nil` o una referencia; un campo entero solo acepta un entero.

`peek @<dirección>` imprime una palabra del heap como `@<dirección>: <16 dígitos hexadecimales en minúscula>`. La dirección debe ser múltiplo de 8 y caer dentro de un objeto (su cabecera o su contenido); el contenido de los bloques libres no forma parte del contrato.

`print` ahora también muestra enteros: `r2 = -12`. Los enteros literales tienen un `-` opcional seguido de dígitos, y su valor debe caber en un entero de 64 bits con signo (de −9223372036854775808 a 9223372036854775807). El índice de campo `k` va de 0 a 15.

## Errores de ejecución

Cuando una instrucción no se puede ejecutar, el programa se detiene con uno de estos mensajes exactos, revisados en este orden:

| Mensaje         | Cuándo                                                                                 |
| --------------- | -------------------------------------------------------------------------------------- |
| `not an object` | `mov … rS.k` o `store rS.k …` y el registro no guarda una referencia                   |
| `no such field` | el objeto es una cadena, o `k` no es menor que su número de campos                     |
| `type mismatch` | `store` de un entero en un campo puntero, o de `nil`/una referencia en un campo entero |
| `bad address`   | `peek` en una dirección que no es múltiplo de 8 o que no está dentro de un objeto      |

La validación también rechaza operandos mal formados: enteros fuera de rango, un índice de campo mayor que 15, un `store` cuyo origen es un campo o un `peek` sin `@`.

## Ejemplos

```text
heap 128
new r0 pip
peek @0
peek @8
peek @16
peek @24
```

```text
@0: 0000050301000020
@8: ffffffffffffffff
@16: 0000000000000000
@24: ffffffffffffffff
```

Una cadena guarda sus bytes en orden, así que la primera palabra se lee “al revés”:

```text
heap 64
str r0 heap-allocated
peek @0
peek @8
peek @16
print r0
```

```text
@0: 0000000e02000018
@8: 6c6c612d70616568
@16: 000064657461636f
r0 = @0 string 24 "heap-allocated"
```

Un campo puntero guarda la dirección de su destino:

```text
heap 128
new r0 pi
str r1 leaf
store r0.0 r1
store r0.1 7
mov r1 nil
mov r2 r0.0
print r0
print r2
peek @8
```

```text
r0 = @0 record 24 [@24, 7]
r2 = @24 string 16 "leaf"
@8: 0000000000000018
```

Un registro con un entero no se vuelve puntero solo porque su valor parezca una dirección:

```text
heap 64
new r0 pi
store r0.1 5
print r0
mov r1 16
store r0.0 r1
print r0
```

```text
r0 = @0 record 24 [nil, 5]
error: line 6: type mismatch
```

## Cómo implementarlo

- Escribe dos funciones auxiliares, leer palabra y escribir palabra, que conviertan entre 8 bytes del heap y un `u64` en orden little-endian. Todo lo demás (cabecera, campos, `peek`) pasa por ellas.
- Arma la cabecera con desplazamientos y `|`, y lee cada campo de vuelta con un desplazamiento y una máscara. Imprímela en [hexadecimal con ceros a la izquierda](ref:hex-format "Da formato a un entero de 64 bits sin signo con ancho fijo y ceros a la izquierda") (`"%016" PRIx64` en C, `std::format("{:016x}", w)` en C++, `{:016x}` en Rust).
- Representa los valores de los registros como una unión etiquetada: nil, entero o referencia. Nunca adivines el tipo a partir del número.
- Para `peek`, recorre el heap hasta el bloque que contiene la dirección y comprueba que sea un objeto.

## Cómo probar localmente

```sh
printf 'heap 128\nnew r0 pip\npeek @0\npeek @8\n' | ./.shipcode/app
```

## Pistas de depuración

- **Bytes hexadecimales invertidos:** estás imprimiendo los bytes en orden de memoria en lugar del valor de la palabra.
- **Mapa de punteros desplazado:** el campo 0 corresponde al bit 40, no al 55.
- **`nil` aparece como `@18446744073709551615`:** revisa la palabra con todos los bits en uno antes de tratar el campo como dirección.
- **`-9223372036854775808` no se puede leer:** su valor absoluto no cabe en un entero con signo; lee la magnitud como entero sin signo.

## Criterios de aceptación

- La palabra de cabecera de un registro y sus campos iniciales (`nil` y `0`) son exactos.
- La cabecera de una cadena y sus palabras de contenido (little-endian, relleno en cero) son exactas.
- Los bits del mapa de punteros siguen el orden de las letras del layout.
- Los campos enteros guardan y devuelven valores en complemento a dos, incluidos el mínimo y el máximo de 64 bits.
- Un campo puntero guarda la dirección destino y se puede seguir con `mov`.
- Guardar `nil` escribe `ffffffffffffffff`.
- `mov` copia registros, enteros y `nil`.
- Un entero en un campo puntero, o una referencia en un campo entero, se detiene con `type mismatch`.
- Un campo más allá del último, o cualquier campo de una cadena, se detiene con `no such field`.
- Acceder a través de un registro que guarda `nil` se detiene con `not an object`.
- `peek` dentro de un bloque libre se detiene con `bad address`.
