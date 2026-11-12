## Escaneo y filtro con WHERE

Ya proyectas columnas de cualquier tabla. Ahora agregas el filtro más común: `WHERE columna = literal`. En esta etapa lo resuelves con un **escaneo completo**: recorres todas las filas y te quedas con las que cumplen. En las dos siguientes aprenderás a evitar ese recorrido con índices y con el rowid.

### La gramática que aceptas

```text
consulta := SELECT resultado FROM nombre [WHERE nombre = literal] [;]
literal  := 'texto' | entero
entero   := [-] dígitos              (cabe en 64 bits con signo)
```

- Dentro de un texto, dos comillas seguidas `''` representan una comilla: `'O''Hara'` es `O'Hara`.
- La columna del `WHERE` puede ser cualquiera de la tabla, el alias `INTEGER PRIMARY KEY` o `rowid`. No necesita estar en el resultado.
- `SELECT COUNT(*) FROM t WHERE …` cuenta las filas que cumplen.

### Modelo mental: cuándo dos valores son iguales

SQLite compara según la [clase de almacenamiento](https://www.sqlite.org/datatype3.html#comparisons "Reglas de comparación entre clases de almacenamiento") de cada valor. Este proyecto usa esta versión simplificada:

| Valor de la fila     | Literal de texto                   | Literal entero                      |
| -------------------- | ---------------------------------- | ----------------------------------- |
| NULL o valor ausente | nunca igual                        | nunca igual                         |
| texto                | igual si los **bytes** son iguales | nunca igual                         |
| entero               | nunca igual                        | igual si es el mismo valor          |
| real                 | nunca igual                        | igual si es el mismo valor numérico |
| BLOB                 | nunca igual                        | nunca igual                         |

La comparación de texto distingue mayúsculas (`'lima'` no es `'Lima'`), como la intercalación `BINARY` de SQLite. Los enteros se comparan como enteros de 64 bits, no como reales: `9007199254740993` y `9007199254740992` son distintos.

Las pruebas solo comparan columnas de texto con literales de texto y columnas enteras (o el rowid) con literales enteros. En comparaciones mixtas, SQLite aplica la [afinidad de tipo](https://www.sqlite.org/datatype3.html#type_affinity "Conversión que SQLite aplica según el tipo declarado de la columna") de la columna (por ejemplo, `'31' = 31` puede ser verdadero) y este proyecto no la implementa.

### El contrato

- Las filas que cumplen se imprimen como en la etapa anterior, en **orden de rowid**, que es el orden del escaneo. La etapa «B-tree de índice» explica cuándo un índice cambia ese orden.
- Si ninguna cumple, no se imprime nada (código 0).
- Errores: `error: no such column: <nombre>` también para la columna del `WHERE`, y `error: syntax error…` si falta el `=` o el literal.

```sh
mysqlite shop.db "SELECT id, name FROM customers WHERE city = 'Lima'"
```

```text
1|Ana
9|Ines
17|Quique
25|Yolanda
33|Gael
41|Oscar
```

```sh
mysqlite library.db "SELECT id, phone FROM members WHERE name = 'O''Hara'"
mysqlite library.db "SELECT id, name FROM members WHERE phone = '555-0134'"
```

```text
21|
34|Vera
```

El escenario usa comillas dobles del shell para que la consulta pueda llevar comillas simples.

### Cómo implementarlo

1. Extiende el tokenizador con cadenas (`'…'`, con `''` como escape) y enteros con signo. Convierte el literal a texto o entero de 64 bits.
2. Resuelve la columna del `WHERE` igual que las del resultado: rowid o posición k.
3. Durante el recorrido, calcula el valor de esa columna en cada fila (NULL si el registro es corto) y aplica la tabla de igualdad.
4. Separa «elegir filas» de «imprimirlas»: en la próxima etapa cambiarás cómo se eligen sin tocar cómo se imprimen.

### Cómo probar localmente

```sh
sqlite3 demo.db "CREATE TABLE t(a TEXT, n INTEGER); INSERT INTO t VALUES ('x', 1), ('X', -5), (NULL, 1);"
./.shipcode/mysqlite demo.db "SELECT a FROM t WHERE n = 1"
./.shipcode/mysqlite demo.db "SELECT n FROM t WHERE a = 'x'"
sqlite3 demo.db "SELECT n FROM t WHERE a = 'x'"
sh harness/run.sh < escenario.sh
```

### Depuración

- Salen filas con NULL: tu comparación trata NULL como cadena vacía o como 0.
- `'lima'` encuentra `Lima`: comparas sin distinguir mayúsculas.
- `O''Hara` no encuentra nada: el tokenizador no convierte `''` en una comilla.
- El literal de 64 bits encuentra dos filas o ninguna: lo conviertes a real.
- `-70000` no encuentra `int24`: revisa la extensión de signo de los enteros de 3 bytes.
- `WHERE id = 12` en `loans` falla: `INT PRIMARY KEY` no es alias; compara el valor del registro.

### Criterios de aceptación

- ✅ Filtra por igualdad de texto en varias hojas.
- ✅ Filtra por igualdad de enteros.
- ✅ No imprime nada si ninguna fila cumple.
- ✅ Compara texto byte a byte: `'lima'` no es `'Lima'`.
- ✅ Entiende una comilla doble `''` dentro de un literal.
- ✅ Los valores NULL o ausentes nunca son iguales a un literal.
- ✅ Filtra por la columna INTEGER PRIMARY KEY (el rowid).
- ✅ Filtra por `rowid` en una tabla sin alias.
- ✅ Compara un literal negativo con un entero de 24 bits.
- ✅ Compara exactamente un literal mayor que 2^53.
- ✅ Filtra por una clave INT PRIMARY KEY guardada en el registro.
- ✅ Cuenta solo las filas que cumplen el WHERE.
- ✅ Informa `error: no such column` en el WHERE.
