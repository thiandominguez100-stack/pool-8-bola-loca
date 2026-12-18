# Pool 8 · Bola Loca

Primera fase de un juego web de billar de ocho bolas, inspirado en la referencia visual compartida.

## Cómo jugar

1. Abre `index.html` en un navegador moderno.
2. Mueve el cursor sobre la mesa para orientar el taco y la guía de dirección.
3. Ajusta la potencia con el control inferior.
4. Pulsa sobre la mesa o el botón **TIRAR**. También puedes usar la barra espaciadora.
5. Si la blanca cae, pulsa en un lugar libre de la mesa para colocarla de nuevo.
6. Usa **REINICIAR** o la tecla `R` para comenzar otra partida.

## Incluido en esta fase

- Mesa de billar dibujada con Canvas y diseño adaptable.
- Quince bolas de objetivo, bola blanca y seis troneras.
- Movimiento, fricción, colisiones entre bolas y rebotes en las bandas.
- Guía de puntería, taco, control de potencia y colocación de la bola blanca.
- Turnos locales para dos jugadores, asignación de lisas/rayadas y condición básica de victoria con la bola 8.

## Limitaciones conocidas de la fase 1

- Es un modo local de dos jugadores en el mismo dispositivo; todavía no hay rival con IA ni multijugador en red.
- Las reglas de faltas y las combinaciones reglamentarias de billar todavía son simplificadas.
- Los efectos de sonido, animaciones avanzadas y opciones de personalización quedan para fases posteriores.

## Archivos

- `index.html`: estructura de la interfaz.
- `styles.css`: diseño visual y adaptación a pantallas pequeñas.
- `game.js`: renderizado, controles, físicas y reglas iniciales.

No requiere instalación de paquetes ni herramientas de compilación.
