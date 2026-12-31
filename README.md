# Sala de control

Una página para ver en qué está cada bot, cada proyecto y cada idea. Solo muestra: no cambia ni envía nada.

La página no contiene datos. Los lee cada 10 segundos desde `eventos.jsonl`, en un repositorio privado aparte, con una clave de solo lectura que queda guardada en el navegador de cada equipo.

## Abrirla

1. Entra a la página publicada.
2. Escribe el repositorio de datos (`usuario/mapa-datos`) y la clave.
3. Para probar sin clave, toca **Ver un ejemplo**.

En el computador, sin publicar: `python3 -m http.server 8000 --bind 127.0.0.1` y abre `http://127.0.0.1:8000`.

## Las vistas

- **Bots**: un cuadro por bot, siempre en el mismo lugar. El que trabaja se ilumina y muestra su tarea y cuánto lleva. Los cuadros cambian de tamaño para que quepan todos. Al lado, lo que espera tu aprobación.
- **Un bot**: al tocar su cuadro, sus proyectos con todas las etapas.
- **Proyectos**: la lista completa, con lo que pasa ahora y lo que sigue. Primero los que tienen a alguien trabajando.
- **Mapa**: los bots, sus proyectos y sus etapas conectados.
- **Historial**: en el computador agrega una línea de tiempo del día por bot. Al pasar por una barra se ve qué trabajo fue. Más de 3 horas sin avisos cuentan como pausa y no se dibujan.

`app.js` lee los datos y dibuja el mapa y los paneles; `vistas.js` dibuja lo demás. Las letras están en `letras/`, con su licencia libre.

## Moverse en el mapa, en el computador

Arrastra con el mouse o desliza dos dedos en el trackpad para moverte. Pellizca, o usa Ctrl/Cmd y la rueda, para acercar y alejar. **Ver todo** encuadra el mapa completo.

## Bots que ayudan

Un bot que avisa en un proyecto de otro aparece chico y transparente a la derecha de ese proyecto. Mientras trabaja ahí, brilla.

## Historial

Muestra las tareas hechas por día, semana o mes. Sale de los mismos avisos; no guarda nada aparte. Una tarea es un `trabajo_empezado` con su `trabajo_terminado`, o una etapa o proyecto terminado. Lo que otros bots hicieron para ella aparece al abrirla. Una tarea que cruza la medianoche cuenta en el día en que terminó. En la oficina solo salen las tareas con algún bot de la oficina.

## Versiones nuevas

La página revisa cada minuto si se publicó una versión más nueva y se recarga sola. Espera si estás escribiendo o viendo el ejemplo.

## La clave

Clave de GitHub de tipo *fine-grained*, solo para `mapa-datos`, con permiso **Contents: Read-only** y nada más. Si pierdes un equipo, bórrala en GitHub. Las páginas publicadas bajo el mismo `usuario.github.io` comparten el guardado del navegador: no publiques ahí páginas de otras personas.

## Formato de los avisos

Una línea JSON por aviso, siempre al final, sin tocar las anteriores:

```json
{"id":"ev-0002","fecha":"2026-12-29T21:30:00-03:00","bot":"Nombre","tipo":"etapa_nueva","destinoId":"huerto","titulo":"Huerto","etapa":"Plantar","texto":"Detalle","dependeDe":["Medir"]}
```

| Tipo | Efecto |
|---|---|
| `idea_nueva`, `idea_aparcada`, `idea_descartada` | Crea o archiva una idea |
| `proyecto_nuevo`, `proyecto_pausado`, `proyecto_terminado` | Crea o archiva un proyecto. Con el `destinoId` de una idea, la convierte y conserva su historia |
| `etapa_nueva`, `etapa_empezada`, `etapa_terminada` | Agrega o avanza una etapa. En una idea, `etapa_nueva` agrega una rama |
| `espera_aprobacion`, `espera_a_alguien` | Queda esperando |
| `decision` | Registra la decisión y cierra la espera de esa misma `etapa` (o la del proyecto, si `etapa` es `null`) |
| `trabajo_empezado`, `trabajo_terminado` | Enciende o apaga el brillo. Un trabajo corto se ve al menos un minuto desde que empezó. Se apaga solo tras 60 minutos sin avisos |

`pedidoPor` es opcional en los avisos de trabajo: el nombre del bot que encargó ese trabajo, o el de la persona si lo pidió ella. Con él, el historial guarda lo que hizo un ayudante dentro de la tarea principal.

`dependeDe` es opcional: nombres de etapas del mismo proyecto o, en `proyecto_nuevo`, los `destinoId` de otros proyectos. Sin él, las etapas van una después de otra.

Estancado: más de 5 días sin avance (se cambia en Ajustes). Seguimiento: 2 días esperando a otro.

## Dibujos de los bots

En el repositorio de datos, `figuras.json` dice qué dibujo usa cada bot: `{"Nombre del bot": ["flor", "verde"]}`. Sin él, cada bot muestra su inicial. Se vuelve a leer al recargar la página o cuando llega un aviso.

La sala muestra siempre a los bots de este archivo, en ese orden y con el coordinador primero, y suma solo a los bots nuevos cuando mandan su primer aviso. Con `"Nombre del bot": "oculto"` ese bot y sus ramas no salen en la sala; sus avisos siguen guardados y en el historial.

- Formas: `cuadrado`, `triangulo`, `circulo`, `ovalo`, `pastilla`, `flor`, `hexagono`, `nube`, `coordinador`.
- Colores: `azul`, `cafe`, `rosado`, `naranjo`, `rojo`, `verde`, `negro`, `ambar`, `gris`.

## La oficina

En `/oficina/` hay un edificio de tres pisos donde se ve trabajar a los bots. Usa los mismos avisos y la misma clave que el mapa; no pide avisos nuevos.

- Trabajando: en su escritorio, con luz azul. Por aprobar: camina por su piso con luz morada. Libre: camina sin luz.
- Si un bot trabaja en el proyecto de otro, los fantasmas de los dos se juntan en una sala con el nombre del proyecto. Hay una sala por piso.
- `oficina.json`, en el repositorio de datos, dice quién trabaja en cada piso, del 1 al 3. En el piso 1 el primero va en la recepción; en el 3, en la oficina del centro. `jefe` lleva corbata.

```json
{ "nombre": "Empresa", "jefe": "Gerente", "pisos": [{ "nombre": "Atención", "bots": ["Uno"] }, { "nombre": "Tecnología", "bots": ["Dos"] }, { "nombre": "Gerencia", "bots": ["Gerente"] }] }
```

Se ve sin clave en `/oficina/?ejemplo`. El 3D usa three.js 0.170 (licencia MIT), incluido en `oficina/vendor`.

## Pruebas

`npm test`
