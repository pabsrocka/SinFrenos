# Sin Frenos

Doce carriles, el acelerador a fondo y ni un freno. Adelanta, esquiva y aguanta todo lo que puedas.

Es un juego para el móvil que se abre como una página web, se instala como una aplicación y funciona sin conexión.
Está inspirado en el clásico *Kamikaze Race*.

## 1. Subirlo a GitHub

Se hace una sola vez, mejor desde el ordenador. La web de GitHub está en inglés: entre comillas va lo que pone en cada botón.

1. Entra en [github.com](https://github.com) con tu cuenta.
2. Arriba a la derecha, pulsa **+** y luego «New repository».
3. En «Repository name» escribe `sin-frenos`. Déjalo en «Public» y pulsa «Create repository».
4. En la página que sale, pulsa el enlace «uploading an existing file».
5. Abre en tu ordenador la carpeta `sin-frenos`, selecciona **todo lo que hay dentro** y arrástralo a la página.
   Tienen que verse `index.html` y la carpeta `iconos`, entre otros.
6. Espera a que termine la carga y pulsa el botón verde «Commit changes».
7. Arriba, entra en «Settings» y, en el menú de la izquierda, en «Pages».
8. En «Branch», cambia «None» por «main», deja «/ (root)» al lado y pulsa «Save».
9. Espera uno o dos minutos y recarga esa página. Arriba aparecerá la dirección de tu juego, parecida a esta:
   `https://TU-USUARIO.github.io/sin-frenos/`

Esa es la dirección que abres en el móvil y la que puedes pasar a quien quieras.

## 2. Instalarlo en el móvil

**Android (con Chrome).** Abre la dirección y pulsa «Instalar en el móvil», debajo del botón JUGAR.
Si no sale, abre el menú de los tres puntos y elige «Añadir a pantalla de inicio» o «Instalar aplicación».

**iPhone (con Safari).** Abre la dirección, pulsa el botón de compartir (el cuadrado con una flecha hacia arriba)
y elige «Añadir a pantalla de inicio».

Ábrelo una vez con conexión. Cuando ponga **«Listo para jugar sin conexión»** ya no la necesita:
puedes comprobarlo poniendo el modo avión.

## 3. Cómo se juega

- Toca la **mitad izquierda** de la pantalla para cambiar un carril a la izquierda, y la **mitad derecha** para la derecha.
- Los tres carriles de la izquierda vienen de frente. Pasan pocos coches, pero muy rápidos: antes de cada uno verás la luz de sus faros.
  Sirven para salir de un apuro, no para quedarse.
- El coche acelera siempre. Cada vez irás más deprisa.
- Nunca se cierra el paso del todo: siempre hay un hueco, aunque a veces haya que buscarlo.
- La línea fina de arriba enseña cuánto te queda para tu récord. Tus mejores marcas están pintadas en el asfalto.
- En pausa están los ajustes (sonido, música y vibración) y tu top 10. En el iPhone no hay vibración, porque Apple no deja a las webs usarla.

En el ordenador se juega con las flechas del teclado y se pausa con la barra espaciadora.

## 4. Si más adelante cambias algo

Sube los archivos nuevos al mismo sitio («Add file» y luego «Upload files») y pulsa «Commit changes».
En el móvil, abre el juego una vez con conexión para que descargue la versión nueva; la verás en cuanto vuelvas a la pantalla de inicio o al abrirlo otra vez.

Las marcas se guardan solo en tu móvil. Si borras los datos del navegador o desinstalas el juego, se pierden.

## Qué hay en la carpeta

| Archivo | Para qué sirve |
| --- | --- |
| `index.html`, `estilo.css` | Las pantallas y su aspecto |
| `juego.js` | El dibujo, los controles, las marcas y los retos |
| `motor.js` | La autopista y el tráfico |
| `sonido.js` | El sonido, que se crea al momento |
| `letra.woff` | La letra de los números y los títulos, dibujada para este juego |
| `sw.js`, `manifest.webmanifest`, `iconos/` | Lo que permite instalarlo y jugar sin conexión |
| `taller/` | Pruebas y programas para rehacer la letra y los iconos. **No hace falta para jugar** |

<details>
<summary>Para quien quiera trastear (hace falta Node.js)</summary>

```
node taller/servir.mjs                      abre el juego en http://localhost:4180
node taller/probar-trafico.mjs perfecto     un conductor sin fallos: nunca debe chocar
node taller/probar-trafico.mjs trampas      ningún vehículo puede quitarte la última salida
node taller/probar-trafico.mjs personas     cuánto dura una partida según los reflejos
node taller/crear-iconos.mjs blanco         el icono al revés, en negro sobre blanco
```

</details>
