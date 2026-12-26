/**
 * Motor de cálculo y entrenamiento de redes neuronales desde cero.
 *
 * Este archivo contiene el esqueleto inicial para construir tu propia red neuronal.
 * Completa cada función a medida que avances por las etapas del reto.
 */

import * as fs from "node:fs";

interface OperationPayload {
  op: string;
  [key: string]: unknown;
}

/**
 * Redondea un número flotante a 4 decimales.
 * Si el resultado es cero o no tiene decimales, devuelve un entero exacto.
 */
export function roundValue(val: number): number {
  const n = Number(val.toFixed(4));
  return n === 0 ? 0 : n;
}

function processOperation(payload: OperationPayload): Record<string, unknown> {
  const op = payload.op;

  if (op === "linear-neuron") {
    // Etapa 1: Calcula z = sum(w_i * x_i) + b
    // Recuerda validar que inputs y weights tengan la misma longitud.
    throw new Error("Implementa la combinación lineal de la neurona");
  }

  if (op === "activation") {
    // Etapa 2: Aplica la función de activación ('sigmoid' o 'relu')
    // - Sigmoide: 1 / (1 + Math.exp(-z))
    // - ReLU: Math.max(0, z)
    throw new Error("Implementa las funciones de activación");
  }

  if (op === "loss") {
    // Etapa 3: Calcula la métrica de pérdida ('mse' o 'bce')
    // - MSE: promedio de (pred - target)^2
    // - BCE: promedio de -[y*ln(p) + (1-y)*ln(1-p)], recortando p con eps=1e-7
    throw new Error("Implementa el cálculo de pérdida");
  }

  if (op === "gradient-step") {
    // Etapa 4: Actualiza pesos y sesgo usando descenso de gradiente
    // w_new = w - alpha * grad_w
    // b_new = b - alpha * grad_b
    throw new Error("Implementa el paso de gradiente descendente");
  }

  if (op === "train-epoch") {
    // Etapa 5: Ejecuta una época completa acumulando los gradientes de cada muestra
    // mediante la regla de la cadena (retropropagación) y actualiza los parámetros.
    throw new Error("Implementa la época de entrenamiento");
  }

  if (op === "train-and-predict") {
    // Etapa 6: Entrena la neurona durante 'epochs' épocas y clasifica las entradas de prueba.
    throw new Error("Implementa el entrenamiento convergente y predicción");
  }

  throw new Error(`Operación no reconocida: ${op}`);
}

function main(): void {
  const input = fs.readFileSync(0, "utf-8");
  if (!input.trim()) return;

  try {
    const payload = JSON.parse(input) as OperationPayload;
    const result = processOperation(payload);
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(`error: ${(error as Error).message}`);
    process.exit(1);
  }
}

main();
