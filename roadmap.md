# Roadmap

## Carga de extractos bancarios
- [x] Pantalla "Cargar extracto": lectura con IA, hoja editable, validaciones, guardado en bloque e historial
- [ ] Mejora futura (espera decisión del dueño): cargar extractos en Excel/CSV
- [x] Hoja de revisión: ingresos primero, tipo fijo, descripción del banco bajo un botón, descripción para reporte generada, obligatorios por categoría y alta de clientes/proveedores
- [x] Cuentas regulares aprobadas: alta de clientes, proveedores y contactos del cliente desde la hoja, sin aprobación adicional
- [x] Control de duplicados: tolerancia de 3 días, aviso de periodos que se cruzan y vínculo con cargos recurrentes pendientes
- [x] Traspasos entre cuentas propias desde la hoja: cuenta contraparte, ventana de tipo de cambio MXN/USD y guardado de ambos movimientos
- [x] Lectura por partes de 2 páginas con conexión sostenida, fechas día-mes corregidas, lectura opcional por día o rango, filtro por día en la hoja y duplicados ocultos por defecto
- [ ] Confirmar con el dueño que "Load failed" no se repite en Safari en pestaña completa (causa no confirmada; la llamada fallida nunca llegó al lector)
- [ ] Mejora futura (espera decisión del dueño): desglose de nómina desde el extracto

## Catálogos de Bancos
- [x] Proveedores marcados para pago de impuestos y filtro por categoría en Movimientos, extracto y cargos recurrentes
- [x] Tipos de Movimiento: solo consulta para cuentas regulares

## Modo embebido (Odoo)
- [x] `?embed=1`: solo Sistema Bancario, sin selector de apps ni registro de cuentas
- [ ] Probar dentro del iframe real de Odoo en Safari (descargas y apertura de extractos), una vez publicado
