//! Tu pool de hilos: trabajadores, colas y sincronización.
//!
//! Mantenlo independiente del formato del guion: el conductor (`main.rs`)
//! convierte cada línea `submit` en una tarea (un closure) y se la entrega al
//! pool. Usa solo la biblioteca estándar: `std::thread`, `std::sync::Mutex`,
//! `std::sync::Condvar` y `std::sync::Arc`. La cola de tareas la construyes tú;
//! no uses `std::sync::mpsc` para ella.
