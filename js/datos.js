/* =====================================================================
   CAPA DE DATOS — la app solo habla con "Datos". Hay dos versiones:
   - Supabase (la real, con login y base de datos compartida)
   - Demo (todo en este navegador, para probar sin base de datos)
   Las dos tienen exactamente las mismas funciones.
   ===================================================================== */
(function () {
  const SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";

  function cargarScript(src) {
    return new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = () => mal(new Error("No se pudo cargar " + src));
      document.head.appendChild(s);
    });
  }
  function revisar(res) {
    if (res.error) throw res.error;
    return res.data;
  }

  /* ---------------------------- SUPABASE ---------------------------- */
  async function crearSupabase(cfg) {
    await cargarScript(SUPABASE_JS);
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    let yo = null; // { user_id, hogar_id, nombre, rol, email }

    const api = {
      demo: false,
      async sesion() {
        const { data } = await sb.auth.getSession();
        if (!data.session) return null;
        return api._perfil(data.session.user);
      },
      async _perfil(user) {
        const m = revisar(await sb.from("miembros").select("hogar_id,nombre,rol").eq("user_id", user.id).limit(1).maybeSingle());
        if (!m) throw new Error("SIN_HOGAR");
        yo = { user_id: user.id, email: user.email, ...m };
        return yo;
      },
      async entrar(email, clave) {
        const r = await sb.auth.signInWithPassword({ email, password: clave });
        if (r.error) throw r.error;
        return api._perfil(r.data.user);
      },
      async salir() { await sb.auth.signOut(); yo = null; },
      async recuperarClave(email) {
        const r = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (r.error) throw r.error;
      },
      async cambiarClave(clave) {
        const r = await sb.auth.updateUser({ password: clave });
        if (r.error) throw r.error;
      },
      alCambiarSesion(fn) { sb.auth.onAuthStateChange((ev) => fn(ev)); },

      async miembros() {
        return revisar(await sb.from("miembros").select("user_id,nombre,rol").eq("hogar_id", yo.hogar_id));
      },
      async meses() {
        return revisar(await sb.from("meses").select("*").eq("hogar_id", yo.hogar_id).order("anio").order("mes"));
      },
      async crearMes(anio, mes, saldo_inicial) {
        return revisar(await sb.from("meses").insert({ hogar_id: yo.hogar_id, anio, mes, saldo_inicial }).select().single());
      },
      async actualizarMes(id, cambios) {
        revisar(await sb.from("meses").update(cambios).eq("id", id));
      },
      async partidas(mes_id) {
        return revisar(await sb.from("partidas").select("*").eq("mes_id", mes_id).order("dia").order("orden"));
      },
      async crearPartidas(lista) {
        const filas = lista.map((p) => ({ ...p, hogar_id: yo.hogar_id }));
        return revisar(await sb.from("partidas").insert(filas).select());
      },
      async actualizarPartida(id, cambios) {
        revisar(await sb.from("partidas").update(cambios).eq("id", id));
      },
      async borrarPartida(id) {
        revisar(await sb.from("partidas").delete().eq("id", id));
      },
      async movimientos(desde, hasta) {
        return revisar(await sb.from("movimientos").select("*").eq("hogar_id", yo.hogar_id)
          .gte("fecha", desde).lte("fecha", hasta).order("fecha"));
      },
      async insertarMovimientos(lista) {
        if (!lista.length) return 0;
        const filas = lista.map((m) => ({ ...m, hogar_id: yo.hogar_id }));
        const data = revisar(await sb.from("movimientos")
          .upsert(filas, { onConflict: "hogar_id,huella", ignoreDuplicates: true }).select("id"));
        return data ? data.length : 0;
      },
      async actualizarMovimiento(id, cambios) {
        revisar(await sb.from("movimientos").update(cambios).eq("id", id));
      },
      async borrarMovimiento(id) {
        revisar(await sb.from("movimientos").delete().eq("id", id));
      },
      async reglas() {
        return revisar(await sb.from("reglas").select("clave,categoria").eq("hogar_id", yo.hogar_id));
      },
      async guardarRegla(clave, categoria) {
        revisar(await sb.from("reglas").upsert({ hogar_id: yo.hogar_id, clave, categoria }));
      },
      /* Avisa cuando la otra persona cambia algo (tiempo real) */
      escuchar(fn) {
        const canal = sb.channel("hogar-" + yo.hogar_id);
        ["partidas", "movimientos", "meses"].forEach((t) =>
          canal.on("postgres_changes", { event: "*", schema: "public", table: t, filter: "hogar_id=eq." + yo.hogar_id }, () => fn(t)));
        canal.subscribe();
      },
    };
    return api;
  }

  /* ------------------------------ DEMO ------------------------------ */
  async function crearDemo() {
    const KEY = "cuentas-demo-v1";
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
    let db;
    try { db = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { db = null; }
    if (!db) {
      try { await cargarScript("js/demo-datos.js"); } catch (e) { /* sin datos de ejemplo */ }
      const P = window.DEMO_PLAN;
      const hoy = new Date();
      const mes = { id: uid(), anio: P ? P.anio : hoy.getFullYear(), mes: P ? P.mes : hoy.getMonth() + 1, saldo_inicial: P ? P.saldo_inicial : 0 };
      db = { meses: [mes], partidas: P ? P.partidas.map((p) => ({ ...p, id: uid(), mes_id: mes.id, pagado: false, monto_real: null })) : [], movimientos: [], reglas: [] };
    }
    const guardar = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
    const copia = (x) => JSON.parse(JSON.stringify(x));
    const yo = { user_id: "demo", hogar_id: "demo", nombre: "Kevin", rol: "admin", email: "demo" };
    guardar();
    return {
      demo: true,
      async sesion() { return yo; },
      async entrar() { return yo; },
      async salir() {},
      async recuperarClave() {}, async cambiarClave() {}, alCambiarSesion() {},
      async miembros() { return [{ user_id: "demo", nombre: "Kevin", rol: "admin" }, { user_id: "demo2", nombre: "Daniela", rol: "miembro" }]; },
      async meses() { return copia(db.meses).sort((a, b) => a.anio - b.anio || a.mes - b.mes); },
      async crearMes(anio, mes, saldo_inicial) {
        if (db.meses.some((m) => m.anio === anio && m.mes === mes)) throw new Error("Ese mes ya existe");
        const m = { id: uid(), anio, mes, saldo_inicial }; db.meses.push(m); guardar(); return copia(m);
      },
      async actualizarMes(id, c) { Object.assign(db.meses.find((m) => m.id === id), c); guardar(); },
      async partidas(mes_id) { return copia(db.partidas.filter((p) => p.mes_id === mes_id)).sort((a, b) => a.dia - b.dia || a.orden - b.orden); },
      async crearPartidas(l) { const n = l.map((p) => ({ pagado: false, monto_real: null, ...p, id: uid() })); db.partidas.push(...n); guardar(); return copia(n); },
      async actualizarPartida(id, c) { Object.assign(db.partidas.find((p) => p.id === id), c); guardar(); },
      async borrarPartida(id) { db.partidas = db.partidas.filter((p) => p.id !== id); guardar(); },
      async movimientos(d, h) { return copia(db.movimientos.filter((m) => m.fecha >= d && m.fecha <= h)).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)); },
      async insertarMovimientos(l) {
        const ya = new Set(db.movimientos.map((m) => m.huella)); let n = 0;
        l.forEach((m) => { if (!ya.has(m.huella)) { ya.add(m.huella); db.movimientos.push({ ...m, id: uid(), subido_por: "demo" }); n++; } });
        guardar(); return n;
      },
      async actualizarMovimiento(id, c) { Object.assign(db.movimientos.find((m) => m.id === id), c); guardar(); },
      async borrarMovimiento(id) { db.movimientos = db.movimientos.filter((m) => m.id !== id); guardar(); },
      async reglas() { return copia(db.reglas); },
      async guardarRegla(clave, categoria) { db.reglas = db.reglas.filter((r) => r.clave !== clave); db.reglas.push({ clave, categoria }); guardar(); },
      escuchar() {},
      reiniciarDemo() { try { localStorage.removeItem(KEY); } catch (e) {} },
    };
  }

  window.Datos = {
    async iniciar() {
      const c = window.CONFIG || {};
      return c.SUPABASE_URL && c.SUPABASE_ANON_KEY ? crearSupabase(c) : crearDemo();
    },
  };
})();
