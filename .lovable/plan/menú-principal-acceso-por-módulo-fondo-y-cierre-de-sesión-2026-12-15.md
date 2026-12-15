# Menú principal: acceso por módulo, fondo y cierre de sesión

## Qué verás

1. **Acceso por módulo**
   - Tu cuenta de administrador sigue entrando a los cuatro módulos como hoy.
   - Las demás cuentas solo pueden entrar a **Sistema Bancario** y **Catálogos**.
   - Para esas cuentas, **Cobranza** y **Desempeño** aparecen en gris, sin efecto al pasar el cursor ni al hacer clic, con la leyenda **"Disponible muy pronto."**
   - Si una cuenta no administradora intenta abrir Cobranza o Desempeño escribiendo la dirección directamente, se le regresa al menú principal.

2. **Imagen de fondo**
   - La foto que enviaste cubrirá todo el menú principal, con una capa oscura en el tono de la marca encima para que el logotipo, el texto y las tarjetas se sigan leyendo bien.

3. **Cerrar sesión**
   - Un botón "Cerrar sesión" en la esquina superior derecha del menú principal, que te lleva a la pantalla de acceso.

## Usuarios registrados

Hoy solo existe una cuenta: Diego Gonzalez (diego.gonzalez@powertech.com.mx), administrador y aprobado. Las cuentas nuevas se crean como usuario normal y quedan pendientes de tu aprobación, así que verán Cobranza y Desempeño bloqueados automáticamente.

## Detalles técnicos

- `src/pages/AppSelector.tsx`: marcar `collections` y `desempeno` como `adminOnly`; con `useAuth().isAdmin` decidir si la tarjeta está bloqueada (estilos `opacity`/`grayscale`, `cursor-not-allowed`, `aria-disabled`, sin `onClick`, leyenda "Disponible muy pronto."). Añadir botón "Cerrar sesión" con `signOut()` y `navigate('/auth')`. Fondo con la imagen y una capa `bg-background/80`.
- Imagen: subirla con `lovable-assets` a `src/assets/menu-background.jpg.asset.json` e importarla desde el menú.
- `src/App.tsx`: añadir `requireAdmin` a todas las rutas `/cobranza/*` y `/desempeno/*` (`ProtectedRoute` ya redirige a `/` cuando no es administrador).
- Prueba pequeña de la regla de acceso (qué módulos quedan bloqueados para administrador y para usuario) junto a las pruebas existentes.
- Verificación en el navegador: menú como administrador (cuatro módulos activos, fondo y cierre de sesión). La vista de cuenta no administradora se cubre con la prueba, ya que aún no existe una segunda cuenta.
- Sin cambios en la base de datos: el bloqueo es de navegación; los permisos de datos quedan como están.
