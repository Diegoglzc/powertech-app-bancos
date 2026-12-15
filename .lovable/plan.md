# Regreso al menú principal desde todos los módulos

## Alcance

- Garantizar un acceso visible a **“Cambiar aplicación”** en Cobranza, Catálogos y Desempeño.
- Mantener Bancos sin cambios.
- Conservar la navegación, los permisos y los datos existentes.

## Cambios

1. **Cobranza y Desempeño**
   - Agregar en la cabecera compartida un botón con flecha y el texto **“Cambiar aplicación”**.
   - Mostrarlo cuando la barra lateral esté oculta; al pulsarlo, regresar al selector principal (`/`).

2. **Catálogos**
   - Agregar el mismo acceso junto al encabezado de página para los tamaños en los que su barra lateral está oculta.

3. **Pantallas grandes**
   - Conservar los botones existentes al final de las barras laterales.
   - Evitar que el acceso aparezca duplicado simultáneamente en cabecera y barra lateral.

4. **Consistencia**
   - Reutilizar un mismo botón compartido en los tres módulos para mantener idénticos el texto, el icono y el comportamiento.

## Verificación

- En una ventana de 1000 px de ancho, entrar a Cobranza, Catálogos y Desempeño y comprobar que el botón sea visible y regrese al selector principal.
- Repetir la comprobación en pantallas de 1024 px o más, usando el botón de la barra lateral y sin duplicados en la cabecera.
- Revisar páginas internas de cada módulo para confirmar que el acceso proviene del layout compartido.
- Confirmar que no aparezcan errores de compilación ni de navegación.

## Detalles técnicos

- La causa confirmada es que las barras laterales de Cobranza, Catálogos y Desempeño usan clases que las ocultan por debajo del breakpoint `lg`; el botón actual desaparece con ellas.
- Los cambios se limitarán a los layouts compartidos y a un botón reutilizable de navegación hacia `/`.
