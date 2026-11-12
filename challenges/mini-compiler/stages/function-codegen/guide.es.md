## Compilar funciones

Tu generador ya traduce expresiones, variables y control de flujo del programa principal. Falta lo que hace interesante a un lenguaje: **funciones**. Cada función se compila en su propio chunk, con sus parámetros en las primeras ranuras, y las llamadas se vuelven instrucciones `CALL`. Como en Mini las funciones son valores, una llamada directa y una llamada a través de una variable usan **el mismo mecanismo**.

### Un chunk por función

- La salida muestra `<main>` primero y luego un chunk por función, en el orden en que aparecen en el código. Las declaraciones `fn` no generan código en `<main>`.
- Las funciones se numeran desde 0 en ese mismo orden. Ese número es el operando de `FUNC`.
- En el encabezado, `params=` es la cantidad de parámetros. Los parámetros ocupan las ranuras `0` a `params - 1` y las variables locales continúan con la regla de la etapa 11. `locals=` cuenta parámetros y locales.

### Funciones como valores y llamadas

| Código fuente                          | Bytecode                                                |
| -------------------------------------- | ------------------------------------------------------- |
| nombre de función `f`                  | `FUNC i ; f` (sea para llamarla o para guardarla)       |
| `callee(a1, ..., an)`                  | código de `callee`, de `a1` ... `an` en orden, `CALL n` |
| `return e;`                            | código de `e`, `RETURN_VALUE`                           |
| `return;`                              | `RETURN`                                                |
| fin de una función sin tipo de retorno | `RETURN` implícito, **siempre**                         |
| `e;` donde `e` no tiene valor          | código de `e` sin `POP`                                 |

```text
bytecode
fn add(a: int, b: int) -> int {
  return a + b;
}
print add(1, 2);
```

```text
chunk <main> params=0 locals=0 instructions=6 bytes=14
0000 FUNC 0 ; add
0003 CONST 0 ; 1
0006 CONST 1 ; 2
0009 CALL 2
0012 PRINT
0013 HALT

chunk add params=2 locals=2 instructions=4 bytes=8
0000 GET_LOCAL 0 ; a
0003 GET_LOCAL 1 ; b
0006 ADD
0007 RETURN_VALUE
```

Cada chunk tiene su propio pool de constantes y sus desplazamientos empiezan en `0000`. Un parámetro de tipo función se llama igual que cualquier valor:

```text
bytecode
fn inc(n: int) -> int {
  return n + 1;
}
fn apply(g: fn(int) -> int, x: int) -> int {
  return g(x);
}
print apply(inc, 1);
```

```text
chunk <main> params=0 locals=0 instructions=6 bytes=14
0000 FUNC 1 ; apply
0003 FUNC 0 ; inc
0006 CONST 0 ; 1
0009 CALL 2
0012 PRINT
0013 HALT

chunk inc params=1 locals=1 instructions=4 bytes=8
0000 GET_LOCAL 0 ; n
0003 CONST 0 ; 1
0006 ADD
0007 RETURN_VALUE

chunk apply params=2 locals=2 instructions=4 bytes=10
0000 GET_LOCAL 0 ; g
0003 GET_LOCAL 1 ; x
0006 CALL 1
0009 RETURN_VALUE
```

### Retornos implícitos

- Una función **sin** tipo de retorno termina siempre con un `RETURN` implícito, aunque su última sentencia ya sea `return;`. El optimizador de la etapa 16 lo quitará cuando sobre.
- Una función **con** tipo de retorno no recibe nada al final: el análisis de flujo ya garantizó que todos los caminos retornan. Si su última sentencia es un `if/else` cuyas ramas retornan, el `JUMP` de la rama then apunta al final del chunk y nunca se ejecuta. Así es el código sin optimizar; la etapa 16 lo elimina.

### Cómo implementarlo

1. Recorre las funciones en orden y crea un chunk para cada una con su propio pool y su propio contador de ranuras. Reserva primero las ranuras de los parámetros.
2. Al compilar un nombre, mira su declaración: si es una función, emite `FUNC` con su número; si es parámetro o variable, `GET_LOCAL`.
3. Para decidir si una sentencia de expresión lleva `POP`, usa el tipo que calculó la etapa 7: una llamada a una función sin retorno no deja nada en la pila.
4. Guarda la línea del `(` de cada llamada en su instrucción `CALL`: la VM la mostrará en las trazas de error.

### Prueba local

```sh
printf 'bytecode\nfn log(n: int) {\n  print n;\n}\nlog(1);\n' | ./.shipcode/app
```

`<main>` debe tener `FUNC 0 ; log`, `CONST 0 ; 1`, `CALL 1` y `HALT`, sin `POP`; el chunk `log` termina con `RETURN`.

### Si algo falla

- **Los parámetros aparecen como locales nuevas**: reserva sus ranuras antes de compilar el cuerpo.
- **El número de `FUNC` no coincide**: numera por orden de declaración, no por orden de uso.
- **Sobra un `POP` después de una llamada sin retorno**: consulta el tipo de la expresión.
- **Falta el `RETURN` final en una función que ya termina con `return;`**: sin optimizar, se emite siempre.

### Criterios de aceptación

- ✅ Compila una función en su propio chunk y la llama con `FUNC` y `CALL`.
- ✅ Imprime `<main>` primero y numera las funciones en orden de aparición.
- ✅ Las funciones sin tipo de retorno terminan con un `RETURN` implícito.
- ✅ Solo las llamadas que devuelven un valor van seguidas de `POP`.
- ✅ Los parámetros ocupan las primeras ranuras y las locales siguen.
- ✅ `FUNC` apila un valor función que `CALL` puede invocar y `PRINT` imprimir.
- ✅ Llama una función recibida como parámetro.
- ✅ Una función puede referirse a su propio número (recursión).
- ✅ El código sin optimizar conserva el salto después de una rama que retorna.
