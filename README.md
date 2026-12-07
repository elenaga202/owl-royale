# OWL ROYALE

Minijuego multijugador para navegador. Hasta 8 personas pueden jugar en 4 equipos (búhos), según el modo:

- En modo dual, cada búho tiene un piloto vertical (arriba/abajo) y otro horizontal (izquierda/derecha).

Al crear la partida, el anfitrión elige entre dos modos:

- **Dual** (predeterminado): cada búho necesita dos pilotos, uno por eje. Sus controles se combinan en el servidor.
- **Individual**: cada búho necesita una persona, que controla todo el movimiento con el joystick.

Cada jugador juega desde su propio móvil. Los móviles muestran el mapa y su joystick; la TV/ordenador puede abrir la vista de pantalla grande sin controles.

Durante la partida suena una melodía original generada en el navegador; los botones «Música» y «Efectos» de la pantalla de juego permiten controlar la música y los efectos de sonido por separado.

## Ejecutar en local

Requisitos: Node.js 18 o superior.

```bash
npm install
npm start
```

Abre `http://localhost:3000`. Al crear una sala, puedes participar como jugador o dejar el dispositivo como visor; el anfitrión puede iniciar la partida desde cualquiera de las dos modalidades. El anfitrión elige el modo de juego y comparte el código para que se unan los jugadores. Las plazas se asignan automáticamente. La partida puede empezar cuando haya al menos un búho completo y todos los jugadores presentes estén listos; no hace falta ocupar los cuatro equipos.

Todos los jugadores presentes deben pulsar «Estoy listo». En modo dual, si hay un piloto esperando pareja en otro búho, habrá que completar esa pareja antes de iniciar.

Para usar varios móviles en la misma red Wi-Fi, abre en ellos la dirección local del ordenador que ejecuta el servidor (por ejemplo `http://192.168.1.20:3000`). Para jugar desde redes distintas, despliega el servidor en un hosting Node.js persistente compatible con WebSockets.

## Controles

- En modo dual cada móvil recibe un joystick de un solo eje y el servidor combina ambos valores por búho.
- En modo individual cada móvil recibe un joystick omnidireccional; el servidor permite a ese jugador mover el búho en ambos ejes.
- Solo compiten los búhos con sus plazas completas; los equipos sin ocupar no aparecen en la partida.
- El área jugable se centra y sus dimensiones lineales se reducen un 15% por cada búho menos: quedan al 100%, 85%, 70% o 55% del canvas con 4, 3, 2 o 1 búhos.
- El canvas se muestra al 80% del ancho disponible, manteniendo la proporción y escalando con él todos los elementos del juego.
- En la mecánica temporizada (`ITEM_SPAWN_MODE=timed`), cada partida empieza con hasta un huevo, una bamba y un TokioHotel; el máximo de objetos activos escala con los búhos presentes: 2, 3, 4 o 5 para 1, 2, 3 o 4 búhos. Los objetos caducan entre 4 y 6 segundos después de aparecer y parpadean durante los últimos 2.
- En ambas mecánicas aparecen también txakoli y Miguel durante la partida, tras una espera aleatoria. Se priorizan hasta 5 apariciones de txakoli y 2 de Miguel conforme se liberan huecos; las reposiciones adicionales favorecen los objetos de menor puntuación.
- En la mecánica de mínimo continuo (`ITEM_SPAWN_MODE=minimum`, predeterminada), el máximo total escala con los búhos presentes: 2, 3, 5 o 6 objetos para 1, 2, 3 o 4 búhos, respetando los topes por tipo: 5 huevos, 4 bambas, 3 TokioHotel, 2 txakolis y 1 Miguel. Al inicio aparecen hasta 6 objetos de menor puntuación, con una distribución parcialmente aleatoria, dejando espacio para las apariciones posteriores. En este modo, los objetos permanecen en pantalla hasta que alguien los recoge.
- En PowerShell, activa el modo temporizado con `$env:ITEM_SPAWN_MODE = "timed"; npm start`; para volver al modo mínimo predeterminado, ejecuta `$env:ITEM_SPAWN_MODE = "minimum"; npm start` (o elimina la variable con `Remove-Item Env:ITEM_SPAWN_MODE` antes de iniciar).
- Las Poké Balls aparecen cada 250–350 ms y permanecen 900 ms en caída, así que varias pueden estar cayendo al mismo tiempo. Se permiten hasta 20 activas para evitar bloquear nuevas apariciones cuando se acumulan capturas.
- Si un jugador se desconecta, el movimiento que controlaba vuelve a cero.
- La partida dura 60 segundos y la puntuación pertenece al equipo/búho.

## Estructura

- `server.js`: salas, asignación de plazas, validación de entradas, física, puntuación y sincronización Socket.IO.
- `public/index.html`: vistas de inicio, lobby, mando móvil y pantalla grande.
- `public/app.js`: interfaz, joysticks de eje único y renderizado del mapa.
- `public/style.css`: estilos responsive.

Las salas y partidas se guardan en memoria; no hay cuentas ni base de datos. Se permiten hasta 4 búhos, 8 pilotos en modo dual y 4 jugadores en modo individual.
