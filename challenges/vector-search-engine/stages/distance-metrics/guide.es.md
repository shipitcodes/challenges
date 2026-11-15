## Distancias exactas en todos los lenguajes

Ya tienes una sesión de comandos y un almacén con vectores enteros. Ahora agregas el cálculo que sostiene todo el buscador: la **distancia** entre dos vectores. Lo expones como un comando calculadora, `distance`, que no usa el almacén. Las búsquedas de las siguientes etapas reutilizarán exactamente esta función.

### Las dos métricas

La **distancia euclidiana** mide la longitud del segmento entre dos puntos:

$$
d_{\text{euc}}(a, b) = \sqrt{\sum_{i=1}^{n} (a_i - b_i)^2}
$$

La **distancia coseno** compara direcciones e ignora la magnitud: dos vectores paralelos están a distancia 0, dos perpendiculares a 1 y dos opuestos a 2.

$$
d_{\cos}(a, b) = 1 - \frac{\sum_{i} a_i b_i}{\sqrt{\left(\sum_{i} a_i^2\right)\left(\sum_{i} b_i^2\right)}}
$$

La coseno es habitual con embeddings de texto, donde la dirección del vector codifica el significado y la longitud aporta poco.

### Por qué el orden de las operaciones es parte del contrato

Las operaciones `+`, `-`, `*`, `/` y la raíz cuadrada de [IEEE 754](https://standards.ieee.org/ieee/754/6210/ "Norma de aritmética de punto flotante: estas cinco operaciones se redondean correctamente") dan el mismo resultado en Python, TypeScript y Go si se aplican en el mismo orden. Por eso el contrato fija el cálculo:

1. Calcula con **enteros exactos** las sumas: $S = \sum (a_i - b_i)^2$ para la euclidiana; $p = \sum a_i b_i$, $n_a = \sum a_i^2$ y $n_b = \sum b_i^2$ para la coseno. Con componentes entre -1000 y 1000 y hasta 64 dimensiones, $S \le 256\,000\,000$ y $n_a \cdot n_b \le 4.1 \times 10^{15}$: caben exactos incluso en un `number` de JavaScript (exacto hasta $2^{53}$).
2. Euclidiana: una sola [raíz cuadrada](ref:sqrt "Raíz cuadrada en punto flotante de 64 bits") del entero $S$.
3. Coseno: multiplica los enteros $n_a \cdot n_b$, saca **una** raíz de ese producto, divide $p$ entre ella y resta el cociente de 1.

Otras fórmulas algebraicamente iguales, como $\sqrt{n_a} \cdot \sqrt{n_b}$, pueden diferir en el último bit. Las pruebas evitan casos frontera, pero la fórmula de arriba es la que define el resultado.

### Formato de salida

`distance <valor>` con **exactamente seis decimales**, redondeando el valor de punto flotante: `5.000000`, `0.292893`. Usa el formato de punto fijo de tu lenguaje ([formato fijo](ref:fixed-format "Formatea un número con una cantidad fija de decimales")). Ningún valor de las pruebas cae justo en un empate decimal, así que no importa la regla de desempate de cada lenguaje.

### El comando `distance`

| Campo (en orden) | Valor                               |
| ---------------- | ----------------------------------- |
| `metric`         | `"euclidean"` o `"cosine"`          |
| `a`              | vector con las reglas de la etapa 1 |
| `b`              | vector con las reglas de la etapa 1 |

Errores, en este orden:

1. `error invalid metric`, `error invalid a`, `error invalid b` si el campo falta o es inválido.
2. `error dimension mismatch: expected <len(a)>, got <len(b)>` si las longitudes difieren.
3. `error zero vector` si la métrica es coseno y alguno es el vector cero: el ángulo no está definido. La euclidiana acepta vectores cero.

`distance` **no consulta el almacén**: no depende de su dimensión ni lo modifica.

```jsonl
{"op":"distance","metric":"euclidean","a":[0,0],"b":[3,4]}
{"op":"distance","metric":"euclidean","a":[1,2,3],"b":[4,6,9]}
{"op":"distance","metric":"cosine","a":[1,0],"b":[1,1]}
{"op":"distance","metric":"cosine","a":[1,2],"b":[-2,-4]}
{"op":"distance","metric":"cosine","a":[8,16,24],"b":[2,4,7]}
{"op":"distance","metric":"cosine","a":[0,0],"b":[1,0]}
{"op":"distance","metric":"euclidean","a":[1,2],"b":[1,2,3]}
{"op":"distance","metric":"manhattan","a":[1],"b":[2]}
```

```text
distance 5.000000
distance 7.810250
distance 0.292893
distance 2.000000
distance 0.002591
error zero vector
error dimension mismatch: expected 2, got 3
error invalid metric
```

### Cómo implementarlo

- Escribe una función de distancia que reciba la métrica y dos vectores ya validados. Las búsquedas exacta y aproximada la llamarán miles de veces: que no valide ni imprima.
- Guarda los vectores como enteros. En Python, `int` es exacto; en TypeScript, los enteros de esta magnitud son exactos en `number`; en Go, usa `int64` y convierte a `float64` justo antes de la raíz.
- En Go, un compilador puede fusionar `x*y + z` en una sola instrucción en algunas arquitecturas. Con sumas enteras ese riesgo desaparece; si trabajas con `float64` desde el principio, el resultado sigue siendo exacto porque todos los valores intermedios son enteros pequeños.

### Depuración

- Imprimes `5` o `5.0`: formatea siempre con seis decimales.
- Un resultado coseno difiere en el sexto decimal: revisa que uses una sola raíz del producto y que las sumas sean enteras.
- `error invalid a` cuando esperabas `invalid metric`: valida `metric` primero.
- La distancia de dos vectores idénticos imprime `-0.000000`: no debería ocurrir con la fórmula indicada; revisa el orden de la resta.

### Criterios de aceptación

- Calcula una distancia euclidiana entera.
- Redondea raíces irracionales a seis decimales.
- Devuelve cero para vectores idénticos.
- Suma exacta con 64 dimensiones en los límites.
- Calcula la distancia coseno para varios ángulos.
- La distancia coseno ignora la magnitud; la euclidiana no.
- Mantiene exactos los productos con magnitudes grandes.
- Rechaza coseno con un vector cero.
- Rechaza operandos de distinta longitud.
- Valida `metric`, `a` y `b` en orden.
- Calcula distancias sin depender del almacén.
