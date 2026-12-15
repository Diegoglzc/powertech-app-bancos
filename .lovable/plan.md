# Estatus de cargos recurrentes: Activo, Liquidado y Cancelado

## Qué cambia para ti

**Tres estatus por cargo**
- **Activo**: sigue generando pagos y avisos, como hoy.
- **Liquidado**: ya se terminó de pagar. Queda solo para consulta.
- **Cancelado**: se dio de baja antes de terminar. Queda solo para consulta.

**Listado de Cargos Recurrentes**
- Por defecto muestra solo los activos.
- Filtro arriba de la tabla: Activos, Liquidados, Cancelados y Todos, con el número de cargos en cada uno.
- Las tarjetas de arriba (Mensuales, Quincenales, Domiciliados / Manual) cuentan solo los activos.
- Cada fila muestra su estatus con una etiqueta de color.

**Cómo pasa un cargo a Liquidado**
- Solo: cuando ya pasó su fecha de término y no le queda ningún pago sin atender. Así, la camioneta Saveiro (terminó el 18 de mayo de 2026) y la Mensualidad Crédito Simple 009667381180 (terminó el 2 de junio de 2026) quedan liquidadas en cuanto se aplique el cambio y salen del listado.
- A mano: botón "Marcar como liquidado" en la fila, para cuando se liquida antes de tiempo.
- Si ya pasó la fecha de término pero quedan pagos vencidos sin marcar, el cargo sigue activo para que no se te pase.

**Cómo pasa a Cancelado**
- Botón "Cancelar cargo" en la fila, con una confirmación.

**Qué pasa al liquidar o cancelar**
- Se retiran sus pagos que aún no se han pagado; dejan de salir en la campana y en el calendario de Flujo de Efectivo.
- Se conserva el historial de pagos ya pagados u omitidos.

**Solo consulta**
- Un cargo liquidado o cancelado no se puede editar, pausar ni registrar pagos. Solo se puede abrir su historial de pagos.
- Queda un botón "Reactivar", con confirmación, por si se liquidó o canceló por error. Al reactivarlo, sus pagos se vuelven a programar desde ese día. Lo puede usar cualquier usuario aprobado, para que no dependa de ti.
- Eliminar un cargo sigue siendo solo tuyo, en cualquier estatus.

**Pausar**
- Se conserva la pausa actual como parte de Activo: el cargo aparece en el listado de activos con la etiqueta "Pausado", no genera avisos y se puede reanudar.

## Pasos

1. Guardar el estatus de cada cargo y dejar liquidados los dos que ya terminaron.
2. Hacer que el sistema liquide solo los cargos que terminan, en la misma revisión diaria que ya mantiene los pagos programados.
3. Bloquear en el sistema cualquier cambio a cargos liquidados o cancelados, no solo ocultar los botones.
4. Agregar el filtro, las etiquetas y los botones "Marcar como liquidado", "Cancelar cargo" y "Reactivar" en el listado.
5. Dejar el historial de pagos en solo lectura para cargos no activos.
6. Probar con un cargo de prueba temporal: liquidar, cancelar, reactivar, intento de edición bloqueado y liquidación automática; y revisar el listado y el filtro en la app.

## Detalles técnicos

- Nueva columna `recurring_charges.status` (`active`, `settled`, `cancelled`; por defecto `active`, con CHECK) y `status_changed_at`. `is_active` se conserva y significa solo "pausado" dentro de `active`.
- Backfill: `settled` para cargos con `end_date` anterior a hoy y sin pagos `pending`/`overdue`.
- `generate_recurring_charge_instances`: solo programa cargos `status = 'active'` y `is_active`; antes de programar, pasa a `settled` los activos con `end_date < hoy` y sin pagos sin atender.
- Trigger `sync_instances_on_recurring_charge_change`: al salir de `active` borra los pagos `pending`/`overdue` sin movimiento; al volver a `active` reprograma desde hoy.
- Nuevo trigger BEFORE UPDATE en `recurring_charges`: si el estatus anterior no es `active`, solo permite el cambio de vuelta a `active`. Nuevo trigger BEFORE UPDATE en `recurring_charge_instances`: rechaza cambios si el cargo no está `active`. Las políticas de acceso no cambian (usuarios aprobados y admin actualizan; solo admin elimina).
- `useRecurringCharges.ts`: `status` en el tipo, mutación `useSetRecurringChargeStatus`; la campana ya filtra por cargo activo y se le agrega `status = 'active'`.
- `RecurringCharges.tsx`: filtro en la URL (`?estatus=`), etiquetas y acciones por estatus. `RecurringChargeInstances.tsx`: prop de solo lectura.
- Regla en `AGENTS.md` y prueba de base de datos con un cargo temporal, como en el cambio anterior.

## Ideas opcionales

- Guardar un motivo al cancelar.
- Mostrar en el listado la fecha en que se liquidó o canceló.
