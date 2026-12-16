# CashFlow Commander

Quiero crear una aplicación web que me ayude a controlar el registro de los movimientos bancarios diarios de mi empresa, mientras que me ayuda a crear reportes de flujos de efectivo de manera automatizada. Características específicas:

- Hoja de registro de movimientos para agregar, modificar, de todos los movimientos bancarios por cada banco (tenemos múltiples cuentas, en múltiples bancos y en divisas diferentes), incluso inversiones y créditos. Necesito que limites el error humano en el registro de los movimientos lo más que puedas. Eso significa, opciones limitadas de categoría de movimientos, texto predictivo. Incluso si incorporas que se pueda subir el estado de movimientos en PDF del día y puedas extraer los movimientos te sería lo ideal 
- Cálculo en tiempo real de saldo de cada cuenta en base a los movimientos registrados
- Sección para el registro de bancos, cuentas, créditos, etc.
- Sección para el registro de los tipos de movimientos: P. ej.: Pago de cliente, pago a proveedor, pago de crédito, pago de caja chica, pago de impuestos de importación, etc. 
- Sección para el registro de clientes y proveedores
- Generación de reporte diario de bancos (por banco) vía PDF 
- Sección de control de flujo de efectivo diario - semanal - mensual en base a los registros del banco. Adicionalmente, se debe de poder planear a futuro, ponerle que se programó cierto tipo de gasto e incluir el saldo, posterior a la fecha verificar si se realizó o no el gasto programado
- Generación de reporte de flujo de efectivo vía PDF
- Debe tener distinción de usuarios, ya que solo el administrador (yo) podré visualizar y generar en la parte de los reportes de bancos diarios, así como el flujo de efectivo. Otros usuarios solo deben de poder visualizar la parte de los reportes de bancos 
- Diseño empresarial, pero moderno utilizando logo y pantone que te voy a adjuntar

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://powertech-app-bancos.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/25960cca-90b0-4994-9dff-1eaf131f5144).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
