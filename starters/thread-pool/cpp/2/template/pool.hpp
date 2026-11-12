#pragma once
// Tu pool de hilos: trabajadores, colas y sincronización.
//
// Mantenlo independiente del formato del guion: el conductor (main.cpp)
// convierte cada línea submit en una tarea (por ejemplo, una std::function) y
// se la entrega al pool. Usa solo la biblioteca estándar de C++20: std::thread,
// std::mutex, std::condition_variable y std::unique_lock. La cola de tareas la
// construyes tú; no uses std::async ni bibliotecas de pools para ella.
