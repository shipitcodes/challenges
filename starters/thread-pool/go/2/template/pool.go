package main

// Tu pool de hilos: trabajadores, colas y sincronización.
//
// En Go, un "trabajador" es una de las N goroutines que el pool lanza al
// crearse: son las únicas que ejecutan tareas y viven hasta el apagado. El
// runtime reparte las goroutines entre hilos del sistema operativo; el
// contrato habla de trabajadores, no de hilos del SO.
//
// Mantenlo independiente del formato del guion: el conductor (main.go)
// convierte cada línea submit en una tarea (una func) y se la entrega al pool.
// Usa sync.Mutex, sync.Cond y sync.WaitGroup. La cola de tareas la construyes
// tú; no uses canales (chan) para ella.
