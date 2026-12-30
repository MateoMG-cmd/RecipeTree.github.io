# Árbol de recetas: Matrix of Materia

Página para planear fabricaciones en el modpack **Matrix of Materia** (Minecraft 1.21.1, NeoForge).
Eliges qué quieres hacer y tienes tres vistas:

- **Por etapas**: qué juntar primero y qué hacer después, en tarjetas con casillas y barra de avance.
- **Árbol**: la meta y sus ingredientes; abres solo la rama que te interesa. Incluye el diagrama completo opcional.
- **Materiales y costo**: materiales, máquinas, energía y tiempo.

## Publicarla en GitHub Pages

1. Sube el contenido de esta carpeta a la raíz de un repositorio.
2. En el repositorio: Settings, Pages, "Deploy from a branch", rama `main`, carpeta `/ (root)`.
3. La página queda en `https://<usuario>.github.io/<repositorio>/`.

No necesita compilación. Para probarla en tu computadora:

    python3 -m http.server 8000

y abre `http://localhost:8000`. Abrir `index.html` con doble clic no funciona porque el navegador no deja leer los datos.

## Agregar otro modpack

1. Genera un JSON con el mismo formato que `data/matrix-of-materia.json`.
2. Ponlo en `data/` y agrega una entrada en `data/packs.json`.

Con más de un pack aparece un selector arriba.

## De dónde salen los datos y qué tan exactos son

Las recetas salen de los scripts de KubeJS del pack, las máquinas de Custom Machinery y los JSON de los mods,
aplicando lo que el pack quita o cambia. No se han comprobado una por una dentro del juego.

- Las salidas con probabilidad se calculan como promedio.
- No incluye recetas especiales que copian datos de objetos (mejoras de discos, componentes, camuflaje, café),
  ni los lentes de minería, ni la rotación de formas de FramedBlocks.
- Las cantidades de la sierra de FramedBlocks se calculan a partir del valor de material.
- Unas pocas acciones sin archivo de receta (llenar cubeta, romper cúmulos, mesa de trabajo y antorcha de redstone) se agregaron a mano.
- No hay texturas de Minecraft base: esos objetos usan un cuadro con iniciales.

## Créditos

Sitio de fans, sin relación oficial con los autores.

- Modpack **Matrix of Materia**: recetas, objetos, fluidos, máquinas y texturas propias, de sus autores.
- Mods: KubeJS, Custom Machinery, Lychee, Actually Additions, FramedBlocks, Functional Storage, Refined Storage,
  Modern Dynamics, Pipez, Curvy Pipes, Trash Cans, Flight Blocks, Roomopolis, Stackcraft, Trofers.
- Minecraft es de Mojang Studios.

Las texturas pertenecen a sus autores y cada proyecto tiene su propia licencia: revísalas antes de publicar,
y quita lo que sus autores pidan.

La licencia MIT de este repositorio cubre solo el código de la página, no los datos ni las texturas del modpack y sus mods.
