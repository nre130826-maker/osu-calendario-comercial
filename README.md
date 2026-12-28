# OSU · Calendario comercial

Calendario para los asesores comerciales de OSU. Muestra **en vivo** la programación de producción
(Salas, Colchones y Base camas) y deja **apartar cupos** de producción. El asesor **no puede cambiar
nada** de la programación: solo ve y aparta.

- Cada columna es un día de **entrega al cliente**: muestra lo que se entrega ese día y cuándo se produce (entrega = producción + 1 día; lo del sábado se entrega el lunes). La barra es la capacidad del día de producción.
- Barra de capacidad por día: programado (azul) + cupos apartados (amarillo) + libre.
- **Apartar cupo**: área, tipo de producto, cantidad, día, cliente y N° de pedido (opcional). Sugiere el primer día con cupo y no deja pasar la capacidad del día ni el máximo por día de cada tipo.
- **Mis reservas**: estado de cada reserva (Activa, Usada, Liberada, Vencida). El asesor solo puede liberar las suyas.
- Buscador de pedido, cliente o producto en las tres áreas: dice en qué día se produce y cuándo se entrega.
- "Solo mis pedidos y reservas": filtra por el nombre del asesor (igual que en el campo Vendedor de AppSheet).
- Se actualiza sola cada 3 minutos.

## Cómo está conectado

```
Google Sheet "Esencial.osu 2"
 ├─ OP_Asignaciones  ← la escribe SOLO el Apps Script de producción
 └─ OP_Reservas      ← la escribe este Apps Script comercial (y producción la cierra)
        ▲                                   ▲
 Apps Script "OSU Calendario comercial"     Apps Script "OSU Órdenes de producción"
 (público, sin clave)                       (clave API_TOKEN)
        ▲                                   ▲
 Esta página (GitHub Pages)                 Página de órdenes de producción
```

Es un Apps Script **aparte** y **público** (no pide clave). Solo tiene tres acciones: ver la programación,
apartar un cupo y liberar un cupo propio. No tiene ninguna acción para programar, mover o borrar producción,
así que nadie puede editar la programación desde aquí.

## Instalación

1. **Apps Script**: en script.google.com crea un proyecto nuevo, "OSU Calendario comercial", y pega `apps-script/Comercial.gs`.
2. Ejecuta una vez `setupComercial` (acepta los permisos). Crea la hoja `OP_Reservas` en el mismo Google Sheet.
3. **Implementar › Nueva implementación › Aplicación web**. Ejecutar como **Yo**; quién tiene acceso: **Cualquier usuario**. Copia la URL que termina en `/exec`.
4. Abre `app.js` y pega la URL `/exec` en la línea `const API_URL = '';` (entre las comillas).
5. **GitHub**: crea un repositorio nuevo (público), sube los archivos de `docs/` a la raíz y activa **Settings › Pages** (rama `main`, carpeta `/root`).
6. Comparte con los asesores el enlace de GitHub Pages (`https://<usuario>.github.io/<repo>/`). Para apartar cupos, cada asesor escribe su nombre en ⚙ la primera vez.
7. En el Apps Script de **producción** pega el `Code.gs` nuevo y crea una **nueva versión** de la implementación (para que producción vea y cierre los cupos apartados).

## Reglas de una reserva

| Estado | Cuándo |
|---|---|
| Activa | Recién apartada. Ocupa capacidad en el calendario comercial y en el de producción. |
| Usada | Producción programó ese N° de pedido en el área (automático) o la marcó "Usada". |
| Liberada | La liberó el asesor que la creó o producción. |
| Vencida | El día pasó sin usarse. |

- Solo desde mañana en adelante; los domingos no se puede reservar.
- No se puede pasar la capacidad del día (programado + reservas activas) ni el máximo por día de la categoría.

Sin URL configurada, la página funciona en **modo demo** con datos ficticios guardados solo en el navegador.

## Espumas (2026-12-28a)
Se agregó la línea Espumas (hoja `Osu espumas`). Si el Apps Script comercial aún no tiene la versión nueva, la pestaña muestra un aviso y no deja apartar cupo en esa área.
