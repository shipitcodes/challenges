## Marcos de llamada

Tu VM ejecuta el programa principal completo. Ahora ejecuta **llamadas**: cada llamada abre un [marco de llamada](https://en.wikipedia.org/wiki/Call_stack#Structure "El registro de una llamada activa: qué función corre, por dónde va y dónde empiezan sus variables") (_call frame_) que aísla los parámetros y las variables de esa ejecución y recuerda a dónde regresar. Con esto funcionan la recursión, la recursión mutua y las funciones de primera clase.

### Modelo mental: ventanas sobre una sola pila

Un marco guarda tres datos: **qué chunk** se ejecuta, **su `ip`** y **su base**, el índice de la pila donde empieza su ranura 0. Todos los marcos comparten la misma pila de valores.

```mermaid
---
title: La pila durante add(1, 2) llamada desde main
---
flowchart LR
  subgraph main["marco de main (base 0)"]
    m0["ranura 0"]
    mf["fn add"]
  end
  subgraph add["marco de add (base = índice de a)"]
    a["ranura 0: a = 1"]
    b["ranura 1: b = 2"]
    t["temporales"]
  end
  m0 --- mf --- a --- b --- t
```

La convención de llamada de Mini:

1. El que llama apila la función, luego los argumentos en orden, y ejecuta `CALL n`.
2. `CALL n` encuentra la función `n` posiciones debajo del tope. La base del marco nuevo es la posición del primer argumento: los argumentos **ya son** las ranuras `0` a `n - 1`. Reserva `locals - params` ranuras más y empieza en el byte `0` del chunk llamado.
3. `RETURN_VALUE` desapila el resultado, recorta la pila hasta **debajo de la función** (base − 1), apila el resultado y regresa al marco anterior, que continúa después de su `CALL`.
4. `RETURN` hace lo mismo sin resultado.

Los valores función se comparan por identidad (`f == inc` es `true` si son la misma función) y `print` los muestra como `<fn nombre>`.

### Orden de evaluación

Los operandos se evalúan de izquierda a derecha y los argumentos también; la función que se llama se evalúa antes que sus argumentos. Con funciones que imprimen, ese orden se ve:

```text
run
fn trace(n: int) -> int {
  print n;
  return n;
}
print trace(1) + trace(2) * trace(3);
```

```text
1
2
3
7
```

`false && f()` y `true || f()` no llaman a `f`: ya lo garantizan los saltos de la etapa 12.

### Trazas y desbordamiento de pila

Un error de ejecución imprime una línea por cada marco activo, del más interno al más externo. Cada línea indica la función y la línea del código: para el marco que falló, la del operador que falló; para los demás, la del `(` de la llamada en curso.

```text
run
fn divide(a: int, b: int) -> int {
  return a / b;
}
fn average(total: int, count: int) -> int {
  return divide(total, count);
}
print average(10, 2);
print average(10, 0);
```

stdout: `5`. stderr:

```text
runtime error: division by zero
  at divide (line 2)
  at average (line 5)
  at <main> (line 8)
```

Como máximo puede haber **256 marcos activos**, contando `<main>`. Un `CALL` ejecutado cuando ya hay 256 falla con `runtime error: stack overflow` y la traza de los 256 marcos; la línea del marco más interno es la del `CALL` que no pudo ejecutarse. Así, `<main>` más 255 llamadas anidadas funciona, y una llamada más es un desbordamiento.

### Cómo implementarlo

1. Cambia el `ip` y la base sueltos por una pila de marcos. La instrucción actual siempre se toma del marco del tope.
2. Implementa `CALL`, `RETURN_VALUE` y `RETURN` con la convención de arriba. Revisa el límite **antes** de crear el marco.
3. Para la traza, cada marco necesita saber qué instrucción ejecuta: guarda el desplazamiento de la instrucción actual o deduce el del `CALL` a partir del `ip` guardado.
4. No uses la recursión de tu lenguaje para ejecutar llamadas de Mini: la VM sigue siendo un solo ciclo.

### Prueba local

```sh
printf 'run\nfn fact(n: int) -> int {\n  if n <= 1 { return 1; }\n  return n * fact(n - 1);\n}\nprint fact(10);\n' | node src/index.ts
```

Debe imprimir `3628800`.

### Si algo falla

- **Un parámetro tiene el valor de otro**: la base del marco es la posición del **primer** argumento.
- **Tras volver queda basura en la pila**: recorta hasta base − 1 para quitar también la función.
- **`fact(13)` no da `1932053504`**: la multiplicación debe dar la vuelta (etapa 14).
- **La traza muestra la línea equivocada en los marcos externos**: usa la línea del `CALL`, no la de la instrucción siguiente.
- **El desbordamiento ocurre una llamada antes o después**: cuenta `<main>` como marco.

### Criterios de aceptación

- ✅ Llama una función y usa su resultado.
- ✅ La recursión funciona y `fact(13)` da la vuelta.
- ✅ Ejecuta una función con doble recursión y funciones que se llaman entre sí.
- ✅ Cambiar un parámetro o una local no afecta al llamador.
- ✅ Operandos y argumentos se evalúan de izquierda a derecha.
- ✅ Pasa, devuelve, guarda, compara e imprime funciones.
- ✅ Un `return` sin valor sale del ciclo y de la función.
- ✅ Los operadores de cortocircuito omiten la llamada de la derecha.
- ✅ Un error de ejecución imprime una línea por cada marco activo.
- ✅ 255 llamadas anidadas más `<main>` caben en 256 marcos.
- ✅ El marco 257 es un desbordamiento de pila.
