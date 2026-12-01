# Klereo

Supervise y controle su piscina Klereo Connect desde Gladys: temperatura del agua, pH, redox, presión del filtro, filtración, luces, calefacción y auxiliares.

## Instalación

1. En Gladys, abra **Integraciones** y después la tienda de integraciones externas.
2. Busque **Klereo** y pulse **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** y rellene:

- **Usuario** y **Contraseña**: los de su cuenta Klereo Connect (connect.klereo.fr). La contraseña se guarda como secreto y solo su huella SHA-1 se envía a Klereo, como hace la aplicación web de Klereo.
- **Intervalo de actualización**: frecuencia de lectura de la piscina, en segundos. Klereo actualiza sus datos cada 10 minutos y advierte de que las consultas demasiado rápidas pueden ser bloqueadas; el mínimo es por tanto 600 s.

Pulse **Probar la conexión** para comprobar la cuenta. La integración necesita Internet (solo nube): Klereo Connect no tiene API local.

## Uso

Vaya a **Descubrimiento** y añada su piscina: un dispositivo por piscina, con

- sensores de solo lectura: temperatura del agua, del aire y del local técnico, pH, redox y presión del filtro (los que tenga su equipo);
- interruptores: iluminación, filtración, calefacción y auxiliares. Un interruptor pone la salida en manual, encendida o apagada. Las salidas de corrector de pH, desinfectante, floculante y desinfectante híbrido son de solo lectura: Klereo rechaza controlarlas con una cuenta que no sea profesional.

## Escenas y paneles

- **Disparador «Alerta de piscina activada»**: se emite cuando Klereo señala una nueva alerta. Filtro por piscina y código de alerta; variables `code` y `pool_name`.
- **Acción «Controlar una salida de piscina»**: enciende o apaga la luz, la filtración, la calefacción o un auxiliar; salida `applied`.
- **Acción «Actualizar una piscina»**: lee la piscina ahora (como máximo una vez por minuto); salida `probes`.
- **Widget «Estado de la piscina»**: temperatura del agua, pH y redox (en directo), filtración, número de alertas, un botón de luz y un botón de actualización. Elija la piscina en los ajustes del widget.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-klereo/issues).

Esta integración no está afiliada a Klereo; usa el mismo protocolo en la nube que la aplicación web Klereo Connect.
