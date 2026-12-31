# Crecimiento arbóreo

Un jardín 3D con calendario, libreta y un árbol generado mediante Space Colonization. Usa TypeScript, Three.js y Vite. La interfaz es oscura y plana, con un panel compacto de ajustes y la paleta Bosque profundo.

## Desarrollo y pruebas

```sh
npm ci
npm run dev -- --host 127.0.0.1
npm run build
npm test
```

`npm run preview -- --host 127.0.0.1` sirve la compilación de producción. El script de desarrollo conserva el host `0.0.0.0` cuando no se especifica otro. Las pruebas usan el ejecutor de Node y su soporte nativo de TypeScript, disponible en versiones recientes de Node. Se verificó con Node 26.

## Cómo funciona Space Colonization

Se sigue el método de Adam Runions, Brendan Lane y Przemyslaw Prusinkiewicz, publicado en 2007. La copa se define como un volumen que contiene puntos de atracción. Esos puntos representan espacio disponible para crecer.

En cada iteración se ejecutan estas operaciones.

1. Cada punto busca el nodo de rama más cercano dentro de su radio de influencia.
2. Para cada nodo influido, se suman las direcciones normalizadas hacia sus puntos y se obtiene una dirección de crecimiento. Esta implementación añade persistencia de dirección y un sesgo vertical ajustable.
3. Desde ese nodo se añade un segmento de la longitud indicada por el editor. Cuando regiones diferentes de la copa influyen en distintos nodos, la estructura se ramifica.
4. Los puntos que quedan dentro de la distancia de ocupación dejan de atraer en la siguiente asignación. Su espacio ya se considera alcanzado.
5. El ciclo termina al ocupar los puntos, perder su influencia, dejar de poder añadir segmentos o alcanzar los límites de trabajo.

El resultado es un esqueleto con posiciones, relaciones entre padres e hijos y la iteración de nacimiento de cada nodo. Las ramas principales ya no están dibujadas mediante listas manuales de coordenadas.

Referencia primaria [Modeling Trees with a Space Colonization Algorithm](https://www.algorithmicbotany.org/papers/colonization.egwnp2007.html).

## Semilla fija y reproducibilidad

La semilla del árbol es `24681357`. Se usa una secuencia pseudoaleatoria independiente de la del paisaje para repartir uniformemente los puntos dentro de una copa elipsoidal. El orden de procesamiento y los desempates son estables.

La misma semilla y los mismos parámetros reproducen la misma estructura en esta implementación. Cambiar la anchura, el alcance o la densidad sí cambia la estructura, aunque la semilla se conserve. Mover el tiempo, modificar las hojas o cambiar el color no vuelve a repartir puntos ni a ejecutar el generador.

La semilla está definida en `src/scene/tree-settings.ts`. No cambia al recargar, guardar o restablecer los controles.

## Variables del editor

| Control | Efecto |
| --- | --- |
| Altura del árbol | Cambia la altura del volumen de copa |
| Anchura de la copa | Modifica los radios horizontales del volumen |
| Tronco libre de ramas | Define la proporción de altura para el tallo inicial |
| Puntos de atracción | Modifica el número de muestras disponibles para colonizar |
| Alcance de atracción | Determina hasta qué distancia influye cada punto |
| Longitud de paso | Distancia que avanza un nuevo segmento por iteración |
| Distancia de ocupación | Distancia a la que un punto se considera alcanzado, en múltiplos del paso |
| Tendencia a subir | Añade orientación vertical a los nuevos segmentos |
| Grosor de la madera | Ajusta los radios, sin recalcular el esqueleto |
| Cantidad, tamaño y color de hojas | Cambia el follaje sobre las ramillas terminales |

Las distancias indicadas con `u.` son unidades de escena, sin una equivalencia física establecida. El grosor aproxima un modelo de conductos, sumando pesos de ramas visibles desde las puntas hacia el tronco. Se usa un exponente de 2,3 y un ligero engrosamiento longitudinal. El follaje es una capa visual añadida sobre el esqueleto.

Para una copa más ancha, aumenta su anchura. Para segmentos más pequeños, reduce la longitud de paso. Para explorar una ramificación más detallada, prueba más puntos y una distancia de ocupación menor. La tendencia a subir hace que las nuevas direcciones prefieran la vertical. Los controles interactúan, por lo que conviene cambiar uno por vez.

## Tiempo y calendario

El deslizador recorre el historial real de iteraciones del esqueleto generado con una curva de salida acelerada. Para un porcentaje normalizado t se usa 1 − (1 − t)^2,5. El arranque es más rápido y el tramo final permite afinar el desarrollo maduro. Cada segmento se extiende desde su padre antes de que nazcan sus hijos. Las ramas se engrosan según los descendientes visibles y las hojas se desarrollan durante cinco pasos visuales después de nacer sus ramillas. El tramo final permite completar ese follaje.

La vista de 0 % ya contiene un brote germinado, con el primer segmento completo y dos hojas pequeñas. Estas hojas se desplazan con la punta del tallo inicial y se retiran suavemente al aparecer el follaje de la copa. La cantidad de hojas en cero oculta también las hojas iniciales. El tallo conserva el verde hasta el 8 % del deslizador y pasa gradualmente a café hasta el 42 %. El porcentaje expresa una previsualización artística sin equivalencia en años de vida. Al llegar al 100 % se muestra el resultado alcanzado por el generador, que puede dejar algunos puntos sin ocupar. Retroceder y volver a avanzar reproduce la misma geometría.

El calendario conserva su fecha mientras se experimenta. Cerrar el editor también recupera esa vista y conserva los ajustes de forma.

Los ajustes de apariencia se guardan automáticamente al mover sus sliders, en localStorage bajo `garden.tree-appearance.v1`. Los ajustes de la versión anterior se recuperan y las nuevas variables toman sus valores predeterminados. El tiempo de previsualización no se guarda. El panel muestra únicamente títulos y sliders, con un botón de cierre. Los valores siguen disponibles para lectores de pantalla. El antiguo selector de color se sustituyó por un slider de tono, conservando la saturación y luminosidad del color guardado.

La libreta sigue mostrando un estado vacío cuando el día no contiene recuerdos, sin sustituir la fecha. Los datos del diario siguen siendo ejemplos fijos entre el 3 de julio y el 16 de diciembre de 2026.

## Implementación y límites

- `src/scene/space-colonization.ts` contiene el generador puro, la secuencia aleatoria, las consultas espaciales y el historial de crecimiento.
- `src/scene/colonized-tree.ts` convierte ese resultado en geometría de madera y hojas con Three.js.
- `src/scene/tree-settings.ts` define la semilla, las variables y sus límites.
- `src/scene/garden-scene.ts` conserva el paisaje y conecta el árbol a la escena.
- `src/presentation/garden-app.ts` conecta los controles, el calendario y la libreta.
- `tests/space-colonization.test.mjs` comprueba repetibilidad, conexiones, límites, controles estructurales, validación de ajustes y reproducción exacta de los buffers.

Se inicia un tallo procedural antes de colonizar la copa. La asignación de puntos usa una rejilla espacial. Los cambios estructurales consecutivos se agrupan con una espera de 120 ms. Se evitan segmentos casi duplicados y el trabajo se limita a 2200 nodos y 150 iteraciones para acotar el cálculo interactivo. La semilla y los parámetros predeterminados generan 451 nodos, equivalentes a 450 segmentos, con última iteración de nacimiento 32.

Es una implementación del principio de Space Colonization con estas decisiones de ingeniería y representación. No replica todas las etapas de refinado del artículo, no modela una especie concreta, estaciones, iluminación biológica, raíces o competencia con otros árboles. El tronco inicial y las ramas se dibujan como secciones tubulares, sin una malla orgánica unificada en las bifurcaciones.

La compilación mantiene la advertencia de Vite sobre el tamaño del JavaScript principal. Las pruebas de geometría no requieren WebGL. La comprobación visual se realiza aparte en el navegador.


## Ajustes visuales y cámara

La cabecera con título y logotipo se retiró. La barra inferior contiene únicamente iconos, con nombres accesibles y ayudas al pasar el puntero. La barra y los controles superiores usan café oscuro sólido, iconos verde apagado, esquinas redondeadas y sin bordes. No utilizan sombras, reflejos ni degradados. El calendario, la libreta y el editor comparten superficies oscuras y planas.

La cámara arranca a una distancia de referencia de 12,5 unidades, con límites de 4,8 a 15. Esto permite más acercamiento y restringe el alejamiento. La rueda tiene una respuesta menor y se normalizan las entradas por línea o página. El enfoque acompaña la altura visible del árbol, manteniendo el encuadre independiente del avance temporal. El pequeño claro alrededor del árbol se amplió para que la hierba no oculte el brote.

Se aplicó la paleta elegida Bosque profundo al cielo, la niebla, el suelo y el follaje. El paisaje se transformó en un bosque alrededor de un claro central. Los iconos de la interfaz usan un verde menos luminoso que el acento original de la paleta. Todos los recursos son procedurales u originales del proyecto.

La suite contiene 21 pruebas. Entre ellas se comprueban la aceleración inicial, la presencia y orientación opuesta de las dos hojas, el cambio reversible de verde a café y los límites de la cámara.


## Entorno Bosque profundo

`src/scene/forest-palette.ts` centraliza los seis colores elegidos. `src/scene/forest-environment.ts` crea 144 árboles de entorno a partir de tres prototipos Space Colonization. Cada prototipo utiliza las mismas ramas tubulares y hojas plegadas que el árbol principal y se reutiliza mediante instanciación. La semilla de distribución es 481516, con variantes de árbol reproducibles derivadas de ella. Se conserva un claro central de ocho unidades para esos árboles y un corredor abierto hacia la cámara, para no ocultar el árbol editable.

La hierba se redujo y las flores claras se sustituyeron por 550 pequeños helechos. Una luz suave de claro permite distinguir el árbol central, mientras el bosque conserva la niebla y la atmósfera oscuras. Los árboles secundarios usan versiones con menor detalle del mismo generador del árbol editable. Los más cercanos tienen una escala entre 0,64 y 0,84 respecto a su modelo base. Los más lejanos tienen una escala entre 1,1 y 1,45 y se perciben más pequeños por la distancia. Su altura máxima queda por debajo de la de los antiguos árboles de entorno de hasta 16 unidades.

La interfaz del editor mide 240 px en escritorio. En pantallas estrechas se coloca debajo de la escena y distribuye los controles en dos columnas. Se retiraron descripciones, estadísticas, valores visibles y botones de guardado. El slider de tiempo conserva su curva acelerada y el brote inicial con hojas.

Se comprobaron el guardado automático tras recargar, el estado vacío de la libreta, los controles en escritorio y móvil, la ausencia de sombras y fondos con reflejos en el nav, la compilación y las 21 pruebas existentes. Se verificaron adicionalmente los árboles de entorno reproducibles, el espacio libre alrededor del árbol editable y la validez de los tonos generados por el nuevo slider.


## Luz de claro y pequeños hongos

La iluminación combina un ambiente verde musgo algo más claro con luz cálida difusa sobre el árbol principal. La niebla permite separar los planos del bosque y ver las ramas de los árboles secundarios. La interfaz conserva su tema oscuro y plano.

La dirección cromática se apoyó en esta [referencia visual de Kokiri Forest, en Zelda Wiki](https://zeldawiki.wiki/wiki/File:OoT_Kokiri_Forest.png), recuperada por Dany36. La escena del proyecto se construye con geometría procedural propia.

`src/scene/mushrooms.ts` añade doce hongos pequeños en seis parejas, con seis sombreros rojos y seis morados. Sus posiciones y tamaños son reproducibles, se apoyan en la altura del terreno y mantienen libre el brote central. Se retira parte de la hierba y los helechos de sus pequeñas zonas para que se distingan.

`tests/forest-environment.test.mjs` comprueba la estructura y escala de los árboles de fondo, la repetibilidad de sus posiciones, la cantidad y colores de hongos y su contacto con el terreno. La suite completa incluye 21 pruebas.


## Interfaz de madera y libreta simplificada

Todos los controles, editor, calendario y libreta usan café madera oscuro con texto verde apagado. No hay bordes, separadores, relieves ni sombras en los componentes; se conserva el indicador de foco por teclado. Los renglones de la libreta son parte de su papel, no contornos de la interfaz.

La libreta contiene únicamente fecha, texto y flechas de navegación entre recuerdos. Las fotografías, títulos de entrada, numeración y adornos dejaron de mostrarse. Escape o un toque fuera de la libreta la cierran. Abrir una fecha sin recuerdos conserva esa fecha y muestra «No hay entradas para este día»; las flechas permiten ir al recuerdo previo o siguiente más próximo. Los extremos desactivan la flecha correspondiente.

El bosque tiene 144 árboles instanciados en tres variantes, con el claro central intacto. El ambiente y la luz de día aumentaron suavemente, y la niebla se redujo a 0,025. Ocho halos translúcidos verde dorado se distribuyen bajo la copa. Su respiración es lenta y se detiene con movimiento reducido; comparten una textura procedural y no necesitan posprocesado ni activos externos.

Las alternativas tipográficas están en [docs/fuentes.md](docs/fuentes.md). Son propuestas: no se instalaron ni se aplicaron nuevas fuentes al sitio.
