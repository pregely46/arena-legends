# Internacionalización — ARENA LEGENDS v0.6

Idiomas: **Español** (neutro rioplatense en este proyecto), **English**, **Português (Brasil)**, **Français**, **Italiano**, **Deutsch**. Se muestran con su nombre nativo en Ajustes → General → Idioma. El nombre ARENA LEGENDS no se traduce.

## Cómo funciona
- Detección en la primera visita: `navigator.languages` (primer idioma soportado); sin coincidencia → **inglés**. La elección manual se guarda en `settings.lang` y manda sobre la detección. Cambiar el idioma actualiza la pantalla al instante (la escena se reinicia en su sitio) **sin tocar el progreso**; `<html lang>` acompaña.
- La pantalla de carga y el mensaje de error del HTML (antes de que cargue el juego) también están en los 6 idiomas (`scripts/build.cjs`, script en línea que lee el idioma guardado o el del navegador).
- `src/i18n/index.ts`: `t(clave, {params})` con **respaldo idioma → inglés → español**; una clave que no exista en ningún idioma devuelve la propia clave (se nota a la vista, pero no rompe nada). `tk` para claves dinámicas, `LANGS`, `detectLang`, `setLang`, `onLang`.
- Claves estables en `src/i18n/ui/*.ts` como filas `[es, en, pt, fr, it, de]` (una fila por clave, así es difícil dejar un idioma sin traducir). Los textos de simulación (clases, habilidades, arenas) son en español en `locales/es.sim.ts` y las traducciones en `simTr1.ts`/`simTr2.ts` (`[en, pt, fr, it, de]`). `src/sim/config.ts` conserva los nombres y textos en español sólo como dato de referencia; la UI los muestra siempre por clave (`ab.<clase>.<slot>.n|.d`, `cls.<clase>.*`, `arena.*`).
- 726 claves por idioma. Todo lo visible está en el diccionario: menú, selección, habilidades, resultados, ajustes, clasificación, rangos, logros, desafíos, cosméticos, tutorial, pausa, mensajes de combate, errores, confirmaciones y las instrucciones de controles. Los únicos textos fijos en español son los del **panel de diagnóstico táctil** (`?debug`), que no es parte del juego.
- Cifras y formatos: fechas y números usan `Intl` con el idioma activo (`num`, `fmtDuration`, `toLocaleDateString`).
- Textos largos (alemán/francés): botones y etiquetas se ajustan con `fit()` (reducen la escala hasta un 55 %); las pantallas se revisaron con capturas en los 6 idiomas (`docs/screenshots_v0.6/*_menu.jpg`, `*_seleccion.jpg`, `*_personajes.jpg`).

## Pruebas (`tests/i18n.test.ts`, 11 pruebas) y `tests/browser/meta.py`
Los 6 idiomas con nombre nativo · sin claves faltantes, sobrantes ni vacías · mismos `{marcadores}` en todos los idiomas · cifras de habilidades iguales en todos los idiomas y el daño real de cada habilidad aparece en su descripción · sin español sin traducir en los demás idiomas (con una lista de cognados permitidos) · toda clave usada con `t('…')` en el código existe · textos por entidad (clase, habilidad, arena, logro, desafío, cosmético) completos · detección y respaldo · etiquetas de botones cortas. En navegador: cambio de idioma desde Ajustes, persistencia tras recargar y ningún texto con clave cruda en el menú en los 6 idiomas.

## Agregar un idioma
1. Un archivo en `src/i18n/locales/` y su columna en cada fila de `ui/*.ts`, `simTr*.ts`.
2. Una línea en `LANGS` y en `DICTS`. 3. `npm test` dice qué falta.

## Límites
Las traducciones al inglés, portugués, francés, italiano y alemán fueron escritas por Claude y **no las revisó un hablante nativo**: pueden tener giros poco naturales. Se recomienda una revisión humana antes de una publicación comercial.
