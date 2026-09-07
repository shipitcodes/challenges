use std::io::{self, Read};

fn solve(_input: &str) -> Result<String, &'static str> {
    Err("implementa la capacidad de la etapa actual")
}

fn main() {
    let mut input = String::new();
    if let Err(error) = io::stdin().read_to_string(&mut input) {
        eprintln!("error: {error}");
        std::process::exit(1);
    }
    match solve(&input) {
        Ok(output) => println!("{output}"),
        Err(error) => {
            eprintln!("error: {error}");
            std::process::exit(1);
        }
    }
}
