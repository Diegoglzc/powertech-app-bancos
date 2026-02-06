
# Plan: App de Desempeno - Reportes de Utilidad por Sucursal/Vendedor

## Resumen

Crear una nueva aplicacion dentro del sistema empresarial llamada **"Desempeno"** (o "Resultados"), accesible desde el selector principal. Esta app permitira cargar datos financieros via Excel y visualizar reportes de utilidad por sucursal y vendedor con dashboards interactivos, KPIs y graficos -- superando significativamente lo que actualmente se hace manualmente en Excel.

## Lo que entendi de tu Excel

Tu reporte actual de Torreon (Octubre 2025) contiene 7 pestanas con esta informacion:

1. **Resumen**: Estado de resultados condensado - Venta presupuestada vs real, costos, gastos, gasto ADF proporcional, utilidad. Mensual y acumulado anual.
2. **Comparativas Anual**: Historico mes a mes del estado de resultados con Compromiso vs Presupuesto vs Real por rubro (ventas por linea, costos desglosados, gastos desglosados).
3. **Metas Vta Anual**: Ventas reales vs meta por vendedor, % cumplimiento, diferencia mensual y acumulada.
4. **ER Mensual**: Estado de resultados detallado del mes con desglose de ingresos, costos (productos, servicios, importacion, fletes, etc.) y gastos (nomina, rentas, viaticos, etc.).
5. **Venta x Cliente**: Ranking de clientes por venta mensual, con linea de 80% (Pareto), desglose por vendedor vs no-vendedores.
6. **Ventas x Producto**: Ranking de productos vendidos con costo, tipo de venta (Producto/Servicio/Proyecto), analisis Pareto.
7. **Gastos Mensual**: Desglose de gastos por vendedor y generales de la sucursal.

## Propuesta: Mucho mas que replicar el Excel

En lugar de replicar las pestanas, propongo un sistema con **dashboards interactivos, KPIs dinamicos, y analisis avanzados**:

### Dashboard Principal (por Sucursal)
- **Tarjetas KPI superiores**: Utilidad del mes, % margen, cumplimiento de presupuesto, variacion vs mes anterior
- **Grafico de tendencia**: Utilidad mensual historica con linea de presupuesto
- **Semaforo de salud**: Indicador visual rapido (verde/amarillo/rojo) basado en margen y cumplimiento
- **Selector de periodo**: Mes/Trimestre/Anual, con comparativa periodo anterior

### Seccion: Estado de Resultados
- Vista interactiva del estado de resultados mensual
- Drill-down: click en "Costos" para ver desglose, click en "Gastos" para ver categorias
- Comparativa lateral: Mes actual vs Presupuesto vs Mes anterior
- Vista acumulada anual con grafico de barras apiladas

### Seccion: Ventas y Metas
- **Tablero de vendedores**: Cumplimiento individual con barras de progreso, codigo de colores
- **Ranking de vendedores**: Ordenados por desempeno con tendencia (mejorando/empeorando)
- **Analisis Pareto de clientes**: Grafico 80/20 interactivo
- **Top clientes y productos**: Con margen de ganancia por producto (no solo venta)
- **Mix de ventas**: Producto vs Servicio vs Proyecto con margenes

### Seccion: Gastos
- Desglose por vendedor y generales
- Comparativa mes a mes de gastos por categoria
- Alerta de gastos que exceden el presupuesto

### KPIs Avanzados (que tu Excel no tiene)
- **Margen bruto por vendedor** (no solo venta, sino rentabilidad)
- **Costo de adquisicion por venta** (gastos del vendedor / ventas)
- **Eficiencia de gasto** (gasto vs venta generada)
- **Tendencia de utilidad** 3-6 meses con proyeccion
- **Contribucion por vendedor a la utilidad** (ventas - gastos directos)
- **Concentracion de riesgo**: % de venta en top 3 clientes (Pareto invertido)

---

## Plan de Datos: Inmediato y Futuro

### Fase 1 - Inmediata (para tu reporte actual)
Los datos se cargan via **importacion de Excel**, similar a como ya funciona la importacion de facturas en Cobranza. Se crearan tablas para almacenar:

- **Periodos de reporte** (mes/ano/sucursal)
- **Presupuestos de venta** (meta mensual por sucursal y vendedor)
- **Ventas por cliente/producto** (monto, costo, vendedor, tipo de venta)
- **Costos** (desglose por categoria)
- **Gastos** (desglose por categoria y por vendedor/generales)
- **Gasto ADF proporcional** (configuracion del factor)

### Fase 2 - Futuro (integracion automatica)
Cuando la integracion con Odoo este activa:
- Las ventas se sincronizaran automaticamente desde facturas
- Los costos vendran del modulo de compras/inventario de Odoo
- Los gastos se alimentaran del modulo contable
- Solo quedara manual: presupuestos y metas

---

## Arquitectura Tecnica

### Nuevas Tablas en Base de Datos

```sql
-- Periodos de reporte
performance_periods (id, year, month, branch_id, status, created_at)

-- Presupuestos mensuales por sucursal
sales_budgets (id, period_id, branch_id, seller_id[nullable], 
  budget_amount, line_type[clientes_actuales/nuevos/proyectos/mostrador/servicios])

-- Ventas detalladas del periodo  
performance_sales (id, period_id, branch_id, seller_id, client_name, 
  product_name, amount, cost, currency, sale_type[producto/servicio/proyecto])

-- Costos del periodo
performance_costs (id, period_id, branch_id, category, subcategory, amount)

-- Gastos del periodo (por vendedor o generales)
performance_expenses (id, period_id, branch_id, seller_id[nullable], 
  category, subcategory, amount)

-- Configuracion ADF
adf_config (id, year, month, total_adf_amount, distribution_method)
```

### Nuevos Archivos

**Layout y navegacion:**
- `src/components/layout/DesempenoLayout.tsx` - Layout con sidebar propio
- `src/components/layout/DesempenoSidebar.tsx` - Sidebar de la app

**Paginas principales:**
- `src/pages/desempeno/Dashboard.tsx` - Dashboard principal con KPIs
- `src/pages/desempeno/EstadoResultados.tsx` - Estado de resultados interactivo
- `src/pages/desempeno/VentasMetas.tsx` - Ventas, metas y ranking de vendedores
- `src/pages/desempeno/Gastos.tsx` - Control de gastos detallado
- `src/pages/desempeno/ImportarDatos.tsx` - Importacion de Excel

**Componentes:**
- `src/components/desempeno/KPICards.tsx` - Tarjetas de KPIs
- `src/components/desempeno/ProfitTrendChart.tsx` - Grafico de tendencia de utilidad
- `src/components/desempeno/SellerRankingTable.tsx` - Ranking de vendedores
- `src/components/desempeno/ParetoChart.tsx` - Analisis Pareto (clientes/productos)
- `src/components/desempeno/ExpenseBreakdown.tsx` - Desglose de gastos
- `src/components/desempeno/IncomeStatementView.tsx` - Vista del ER interactivo
- `src/components/desempeno/DataImportDialog.tsx` - Dialogo de importacion Excel
- `src/components/desempeno/BranchSelector.tsx` - Selector de sucursal

**Hooks:**
- `src/hooks/usePerformanceData.ts` - Datos consolidados del periodo
- `src/hooks/usePerformanceBudgets.ts` - Presupuestos
- `src/hooks/usePerformanceImport.ts` - Logica de importacion

**Rutas (App.tsx):**
- `/desempeno/dashboard`
- `/desempeno/estado-resultados`
- `/desempeno/ventas-metas`
- `/desempeno/gastos`
- `/desempeno/importar`

**App Selector:**
- Agregar cuarta opcion "Desempeno" con icono `TrendingUp` y gradiente naranja

### Flujo de Importacion de Excel

Para el reporte inmediato, el flujo seria:

1. El usuario sube un archivo Excel con pestanas estructuradas
2. El sistema detecta el formato (similar al que me compartiste)
3. Parsea cada pestana y muestra una vista previa de los datos encontrados
4. El usuario confirma la importacion
5. Los datos se insertan en las tablas correspondientes
6. El dashboard se actualiza automaticamente

Se soportaran multiples formatos de Excel, pero el formato principal sera uno simplificado con estas pestanas:
- **Ventas**: Cliente, Producto, Vendedor, Monto, Costo, Tipo
- **Costos**: Categoria, Subcategoria, Monto
- **Gastos**: Categoria, Subcategoria, Vendedor (o "General"), Monto
- **Presupuestos**: Vendedor, Meta Mensual

### Orden de Implementacion

1. Migracion de base de datos (crear las 6 tablas con RLS)
2. Layout + Sidebar + Rutas + Entrada en AppSelector
3. Pagina de importacion de datos (Excel)
4. Dashboard con KPIs principales
5. Estado de Resultados interactivo
6. Ventas y Metas (Pareto, ranking vendedores)
7. Control de Gastos

---

## Lo que necesito de ti para el primer reporte

Para poder empezar a construir la importacion y generar tu primer reporte, necesito confirmar:

1. **Sucursales**: Cuantas sucursales manejas? (veo Torreon en el Excel, pero necesito saber todas las que existen - probablemente ya estan en la tabla `branches`)
2. **Formato de carga**: Prefieres que el sistema acepte tu Excel actual tal cual (7 pestanas como el que compartiste), o prefieres un formato simplificado que sea mas facil de llenar?
3. **Gasto ADF**: Como se calcula el proporcional? Es en base al % de venta de la sucursal sobre el total empresa?
4. **Costos de servicios**: En tu Excel mencionas que se aplica un 60% de costo a servicios y proyectos. Quieres mantener ese criterio fijo o que sea configurable?
5. **Acceso**: Esta app debe ser solo para admins o tambien para usuarios regulares (quizas con vista limitada)?

