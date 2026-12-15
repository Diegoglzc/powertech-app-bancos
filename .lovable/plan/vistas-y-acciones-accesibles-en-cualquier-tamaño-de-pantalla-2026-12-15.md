# Vistas y acciones accesibles en cualquier tamaño de pantalla

## Objetivo

Evitar que formularios, botones, tablas o contenido queden fuera del alcance del usuario. Todo contenido que supere el espacio disponible deberá poder recorrerse con desplazamiento vertical u horizontal, sin cambiar la lógica de negocio ni los datos.

## Estado confirmado

- La ventana “Registrar Nueva Cuenta” de `src/pages/Banks.tsx` no limita su alto ni habilita desplazamiento general; al expandir las categorías, los botones “Cancelar” y “Guardar Cuenta” quedan fuera de la pantalla.
- El componente compartido `src/components/ui/dialog.tsx` centra las ventanas, pero no define una altura máxima ni desplazamiento predeterminado.
- Existen 30 archivos con ventanas basadas en ese componente; algunos ya tienen desplazamiento propio y otros dependen del comportamiento compartido.
- Las estructuras generales de los cuatro módulos permiten crecer verticalmente, pero Bancos mantiene una barra lateral fija de 256 px y un margen permanente `pl-64`, incluso en pantallas pequeñas.

## Cambios

### 1. Hacer utilizable el formulario de cuentas bancarias

- Ajustar “Registrar Nueva Cuenta” para que nunca supere el alto visible de la pantalla.
- Mantener el encabezado y las acciones del formulario alcanzables; el contenido intermedio podrá desplazarse verticalmente.
- Conservar la configuración de categorías y sus listas internas, evitando que aniden bloques de desplazamiento que impidan llegar a los botones.
- Revisar también “Editar Cuenta” y “Configurar Categorías Permitidas”, que comparten la misma pantalla y patrones de contenido.

### 2. Proteger todas las ventanas de la aplicación

- Incorporar en `src/components/ui/dialog.tsx` una altura máxima basada en el alto visible del navegador y desplazamiento vertical predeterminado.
- Dejar márgenes laterales en pantallas angostas para que las ventanas no queden pegadas ni cortadas.
- Revisar las ventanas que ya declaran alturas y desplazamientos propios —formularios de catálogos, importaciones, facturas y visor de documentos— para eliminar solamente los conflictos que corten contenido o acciones.
- Conservar el desplazamiento interno de visores y tablas cuando sea necesario, sin convertir todos los contenedores en desplazamientos anidados.

### 3. Revisar las vistas generales de los cuatro módulos

- Comprobar Bancos, Catálogos, Cobranza y Desempeño en pantallas anchas, bajas y angostas.
- Corregir contenedores con altura fija, recorte de contenido o ausencia de desplazamiento cuando impidan llegar a información o acciones.
- Adaptar la estructura de Bancos para que su barra lateral no reduzca permanentemente el contenido en pantallas pequeñas; ofrecer navegación plegable y devolver todo el ancho útil a la vista.
- Mantener desplazamiento horizontal localizado en tablas o reportes que lo necesiten, evitando que toda la página se desplace lateralmente.
- No modificar cálculos, consultas, permisos, importaciones ni registros de la base de datos.

## Detalles técnicos

- Usar `100dvh` con alternativa `100vh` para calcular el alto máximo de las ventanas.
- Aplicar `min-h-0`, `overflow-y-auto` y elementos de pie `shrink-0` donde la estructura flexible lo requiera.
- Aplicar `min-w-0` y `overflow-x-auto` únicamente en los contenedores que presenten desbordamiento horizontal.
- Conservar el tema visual actual y los textos existentes; el cambio se limita a accesibilidad, tamaño y desplazamiento.

## Verificación

- Abrir “Nueva Cuenta” en Bancos con las categorías de ingreso y egreso expandidas y comprobar que “Cancelar” y “Guardar Cuenta” se pueden alcanzar y accionar.
- Repetir la comprobación en el tamaño de la captura, 1489 × 881, y en 1280 × 720, 390 × 844 y 844 × 390.
- Recorrer las vistas principales de Bancos, Catálogos, Cobranza y Desempeño y abrir sus formularios más largos para detectar contenido cortado o botones inaccesibles.
- Comprobar que no aparezca desplazamiento horizontal general y que las tablas anchas conserven su propio desplazamiento.
- Confirmar que la compilación termina sin errores y que no se crean registros de prueba durante la revisión.
