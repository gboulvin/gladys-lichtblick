# LichtBlick

Contratos y precios dinámicos de la electricidad de LichtBlick, cada cuarto de hora.

## Instalación

En Gladys, abre **Integraciones** y luego la tienda de integraciones externas. Busca **LichtBlick** y haz clic en **Instalar**. Espera a que arranque el contenedor.

## Configuración

Abre la pestaña **Configuración** e introduce el correo y la contraseña de tu cuenta de cliente LichtBlick (solo Alemania). El botón **Probar la conexión con LichtBlick** los comprueba. Ajustes opcionales: un número de contrato (vacío = todos los contratos de electricidad), el umbral de precio bajo en €/kWh y el intervalo de actualización.

La integración usa el mismo servicio en la nube que la app de LichtBlick. No es oficial y LichtBlick puede cambiarlo en cualquier momento. Tu contraseña permanece en el contenedor de la integración y nunca se registra en los logs.

## Uso

Cada contrato de electricidad se convierte en un dispositivo con seis sensores de precio en €/kWh: precio actual, precio siguiente, media, mínimo y máximo del día, y media de mañana (disponible cuando LichtBlick publica los precios de mañana, normalmente por la tarde). Los precios se leen cada 15 minutos por defecto.

## Escenas y paneles

**Disparadores:** _Precio bajo el umbral_ (el precio actual acaba de bajar de tu umbral) y _Precios de mañana disponibles_.

**Acción:** _Actualizar los precios_ lee los precios ahora y devuelve el precio actual y el número de franjas.

**Widget:** _Precios de la electricidad_ muestra el precio actual y siguiente, y el mínimo y máximo del día.

## Ayuda

¿Una pregunta o un problema? Pregunta en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abre una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-lichtblick/issues).
