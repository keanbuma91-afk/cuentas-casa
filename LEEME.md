# Cuentas de la casa · Guía de instalación

App web (celular primero) para el calendario de pagos de Kevin y Daniela.
**Frontend:** HTML + CSS + JavaScript sin compilar (se sube tal cual a GitHub Pages).
**Backend:** Supabase (PostgreSQL + login + tiempo real).

---

## 1. Qué hay en la carpeta

```
index.html            ← la app
manifest.json         ← para instalarla en la pantalla del celular
css/estilos.css       ← colores y temas
js/config.js          ← ⚙️ AQUÍ van la URL y la llave de Supabase
js/datos.js           ← habla con Supabase (o con el modo demo)
js/app.js             ← toda la lógica y las pantallas
js/demo-datos.js      ← datos de ejemplo del modo demo (NO subir a producción)
img/                  ← íconos
supabase/1-esquema.sql         ← tablas, seguridad y tiempo real
supabase/2-datos-diciembre.sql ← hogar, usuarios y plan de diciembre 2026
```

Si `config.js` está vacío, la app abre en **modo demostración** (datos solo en ese navegador).
Sirve para mostrarla o probar cambios sin tocar los datos reales.

---

## 2. Supabase (10 minutos)

1. **supabase.com → New project.** Región: **Sydney**. Guarda la contraseña de la base de datos.
2. **SQL Editor → New query →** pega todo `supabase/1-esquema.sql` → **Run**.
3. **Authentication → Users → Add user → Create new user**
   Crea a Kevin y a Daniela con su correo y una contraseña. Marca **Auto Confirm User**.
4. **Authentication → Sign In / Providers →** apaga **“Allow new users to sign up”**.
   Así nadie más puede crearse una cuenta.
5. Abre `supabase/2-datos-diciembre.sql`, cambia los **dos correos** de arriba por los reales,
   pégalo en **SQL Editor → Run**. (Una sola vez.)
6. **Project Settings → API:** copia **Project URL** y la llave **anon public**
   y pégalas en `js/config.js`.

> La llave *anon* es pública por diseño. Lo que protege los datos es el login
> y las reglas **RLS** del esquema: cada persona solo ve las filas de su propio hogar.

---

## 3. GitHub Pages

1. Crea un repo (ej. `cuentas-casa`).
2. Sube **todo menos** la carpeta `supabase/` y el archivo `js/demo-datos.js`
   (esos traen montos reales; no hacen falta en el sitio).
3. **Settings → Pages → Branch: main / root → Save.**
4. En 1–2 minutos queda en `https://TU-USUARIO.github.io/cuentas-casa/`.
5. Vuelve a Supabase: **Authentication → URL Configuration → Site URL** = esa dirección
   (para que funcione “Olvidé mi contraseña”).

---

## 4. Entregársela a Kevin y Daniela

En cada teléfono:
- [ ] Abrir el enlace en **Safari** (iPhone) o **Chrome** (Android), no dentro de WhatsApp.
- [ ] Entrar con su correo y contraseña.
- [ ] **Agregar a pantalla de inicio** (pasos en ☰ Más → Ayuda).
- [ ] Elegir su color en 🎨.
- [ ] ☰ Más → **Descargar avisos del mes** → “Agregar todo”.
- [ ] Prueba: Kevin marca un pago ✓ → a Daniela le aparece “Lo marcó Kevin”.

---

## 5. Cada mes

☰ Más → **Crear mes siguiente**. Copia el plan con estas reglas:
- Lo **semanal** (Amazon los miércoles, renta los lunes, peajes…) cae en los mismos días de la semana del mes nuevo.
- Lo **mensual** queda en el mismo número de día.
- El saldo inicial = saldo estimado de cierre del mes anterior.
- Las fechas 📌 (festivos, avisos) no se copian.

Luego **Editar el plan** para ajustar montos, quitar cuotas terminadas, etc.
Y volver a **Descargar avisos** para el mes nuevo.

---

## 6. Cosas a tener en cuenta

- **Plan gratis de Supabase:** si el proyecto pasa **7 días sin uso**, se pausa y hay que
  reactivarlo desde el panel (un clic). Con uso diario no pasa.
- **Archivos del banco:** el lector acepta los formatos comunes (CommBank, ANZ, Westpac, NAB:
  con o sin encabezados, columnas Debit/Credit o Amount). Si un banco no se lee bien,
  ajustar `leerCSV()` en `js/app.js`.
- **Probar cambios:** deja `config.js` vacío en tu copia local → modo demo.
  Para ver “otro día”: agrega `?hoy=2026-12-15` al final del enlace.

---

## 7. Cómo crecer (ideas listas para la estructura)

| Idea | Dónde |
|---|---|
| Más hogares (otra familia) | Insertar en `hogares` + `miembros`. Ya está aislado por RLS. |
| Notificaciones push reales | Supabase Edge Function + Web Push, o un bot de WhatsApp/Telegram. |
| Gráficas por mes | Nueva pestaña leyendo `movimientos` agrupados por `categoria`. |
| Presupuesto por categoría | Tabla `presupuestos (mes_id, grupo, monto)`. |
| Conexión directa al banco | Basiq (open banking Australia) en vez de subir CSV. |
| Pesos colombianos automáticos | Columna `monto_cop` en `partidas` + tasa del día. |
