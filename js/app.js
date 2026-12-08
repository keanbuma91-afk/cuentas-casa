/* =====================================================================
   CUENTAS DE LA CASA — lógica de la app
   Estructura:
     1. Configuración (categorías, palabras, temas)
     2. Estado y utilidades (fechas, dinero)
     3. Carga de datos
     4. Cálculos (saldos, bloques por pago, meta, semanas)
     5. Pantallas (Inicio, Por pago, Gastos, Meta, Más)
     6. Acciones (marcar, subir CSV, editar plan, crear mes…)
     7. Arranque
   ===================================================================== */
(function () {
"use strict";

/* ========================= 1. CONFIGURACIÓN ========================= */
const GRUPOS = {
  mercado: { n: "🛒 Mercado", plan: true },
  comb:    { n: "⛽ Combustible", plan: true },
  peajes:  { n: "🛣️ Peajes", plan: true },
  fijos:   { n: "🏠 Cuentas fijas", plan: true },
  deudas:  { n: "💳 Cuotas y tarjetas", plan: true },
  col:     { n: "🇨🇴 Envíos a Colombia", plan: true },
  comida:  { n: "🍔 Comida fuera", plan: false },
  impre:   { n: "⚡ Imprevisto", plan: false },
  otro:    { n: "📦 Otro gasto", plan: false },
  ingreso: { n: "💰 Ingreso", plan: false },
  nada:    { n: "↔️ No contar (traspaso)", plan: false },
};
/* Categorías que se pueden elegir en el plan (incluye ingresos) */
const GRUPOS_PLAN = {
  mercado: "🛒 Mercado", comb: "⛽ Combustible", peajes: "🛣️ Peajes", fijos: "🏠 Cuentas fijas",
  deudas: "💳 Cuotas y tarjetas", col: "🇨🇴 Envíos a Colombia", otro: "📦 Otro",
  amazon: "💰 Ingreso Amazon", keb: "💰 Ingreso KEB", ingreso: "💰 Otro ingreso",
};
const PALABRAS = [
  ["mercado", ["woolworths","coles","aldi","iga ","costco","foodworks","harris farm","fruit"]],
  ["comb",    ["bp ","ampol","shell","caltex","7-eleven","7 eleven","puma","united petrol","liberty","fuel","metro petrol"]],
  ["peajes",  ["linkt","transurban","toll","go via","govia"]],
  ["deudas",  ["steppay","step pay","afterpay","zip pay","credit card","tarjeta"]],
  ["col",     ["remitly","wise","western union","xoom","worldremit","ria "]],
  ["fijos",   ["rent","renta","real estate","netflix","spotify","microsoft","google","tpg","telstra","optus","vodafone","amaysim","boost mobile","insurance","seguro","budget direct","racq","aami","energex","origin","agl","alinta","urban utilities","swim","natac"]],
  ["comida",  ["mcdonald","kfc","hungry jack","domino","pizza","subway","uber eats","ubereats","doordash","menulog","guzman","grill'd","nando","oporto","red rooster","cafe","coffee","restaurant","sushi","bakery","starbucks","boost juice","bar ","pub","kebab"]],
];
const TEMAS = [
  ["verde", "Verde", "#1f6f5c", "#f4f1ea"], ["rosado", "Rosado", "#c2185b", "#fdf2f6"], ["morado", "Morado", "#6a3fb5", "#f5f2fb"],
  ["rosamorado", "Rosa y morado", "linear-gradient(120deg,#d81b78,#7b3fc4)", "#faf1f8"], ["azul", "Azul", "#1f5f99", "#eef3f8"],
  ["noche", "Noche", "linear-gradient(120deg,#3b1f4f,#22232c)", "#d17bd6"]];
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DIAS = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];

/* ========================= 2. ESTADO Y UTILIDADES ========================= */
let DB = null;
const S = { yo: null, miembros: [], meses: [], mes: null, partidas: [], movs: [], reglas: new Map(), semana: 0, filtroMov: null };
const $ = (id) => document.getElementById(id);

const HOY = (() => { const p = new URLSearchParams(location.search).get("hoy"); const d = p ? new Date(p + "T12:00:00") : new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); })();
const diasDelMes = (a, m) => new Date(a, m, 0).getDate();
const DIM = () => diasDelMes(S.mes.anio, S.mes.mes);
const fechaDe = (dia) => new Date(S.mes.anio, S.mes.mes - 1, dia);
const diasHasta = (dia) => Math.round((fechaDe(dia) - HOY) / 86400000);
const nombreDia = (dia) => { const n = DIAS[fechaDe(dia).getDay()]; return n[0].toUpperCase() + n.slice(1) + " " + dia; };
const nombreMes = (m) => MESES[m.mes - 1];
const iso = (a, m, d) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const diaDeISO = (s) => { const [y, m, d] = String(s).split("-").map(Number); return (y === S.mes.anio && m === S.mes.mes) ? d : null; };
const esMesActual = () => HOY.getFullYear() === S.mes.anio && HOY.getMonth() === S.mes.mes - 1;
function cuando(dia) { const n = diasHasta(dia); if (n === 0) return "HOY"; if (n === 1) return "Mañana"; if (n === -1) return "Ayer"; return n < 0 ? "Hace " + (-n) + " días" : "En " + n + " días"; }
function money(n) { n = Number(n) || 0; const [e, c] = Math.abs(n).toFixed(2).split("."); return (n < -0.004 ? "−" : "") + "$" + e.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + c; }
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function aNum(s) {
  if (s == null) return null; let t = String(s).replace(/[$\s"A-Za-z]/g, ""); if (!/\d/.test(t)) return null;
  const neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /-$/.test(t); t = t.replace(/[()\-+]/g, "");
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", "."); else t = t.replace(/,/g, "");
  const n = parseFloat(t); return isNaN(n) ? null : (neg ? -n : n);
}
const nombreDe = (uid) => (S.miembros.find((m) => m.user_id === uid) || {}).nombre || "";

let toastT;
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 2800); }
function abrir(id) { $(id).classList.add("on"); }
function cerrar(id) { $(id).classList.remove("on"); }
function irA(v) { document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.v === v)); document.querySelectorAll(".view").forEach((s) => s.classList.toggle("on", s.id === "v-" + v)); window.scrollTo(0, 0); }
/* Botón que pide un segundo toque para confirmar (en vez de ventanas del navegador) */
function confirmarDosToques(btn, textoConfirmar, accion) {
  if (btn.dataset.armado) { delete btn.dataset.armado; btn.textContent = btn.dataset.orig; return accion(); }
  btn.dataset.orig = btn.textContent; btn.dataset.armado = "1"; btn.textContent = textoConfirmar;
  setTimeout(() => { if (btn.dataset.armado) { delete btn.dataset.armado; btn.textContent = btn.dataset.orig; } }, 4000);
}
/* Cambia en pantalla al instante y guarda en la nube; si falla, vuelve atrás */
async function guardarEnNube(promesa, ok) {
  sync("Guardando…");
  try { await promesa; sync("✓ Guardado"); if (ok) toast(ok); }
  catch (e) { console.error(e); sync(""); toast("⚠️ No se guardó. Revisen el internet e intenten otra vez."); await recargar(); }
}
let syncT; function sync(t) { $("sync").textContent = t; clearTimeout(syncT); if (t) syncT = setTimeout(() => ($("sync").textContent = ""), 2000); }

/* ========================= 3. CARGA DE DATOS ========================= */
async function cargarTodo(mesId) {
  let [miembros, meses, reglas] = await Promise.all([DB.miembros(), DB.meses(), DB.reglas()]);
  S.miembros = miembros; S.meses = meses.slice().sort((a, b) => a.anio - b.anio || a.mes - b.mes);
  S.reglas = new Map(reglas.map((r) => [r.clave, r.categoria]));
  if (!meses.length) { S.mes = null; return; }
  meses = S.meses;
  S.mes = meses.find((m) => m.id === mesId)
    || meses.find((m) => m.anio === HOY.getFullYear() && m.mes === HOY.getMonth() + 1)
    || meses.filter((m) => m.anio * 12 + m.mes <= HOY.getFullYear() * 12 + HOY.getMonth() + 1).pop()
    || meses[0];
  await cargarMes();
}
async function cargarMes() {
  const m = S.mes;
  const [partidas, movs] = await Promise.all([DB.partidas(m.id), DB.movimientos(iso(m.anio, m.mes, 1), iso(m.anio, m.mes, DIM()))]);
  S.partidas = partidas.map((p) => ({ ...p, monto: Number(p.monto), monto_real: p.monto_real == null ? null : Number(p.monto_real) }));
  S.movs = movs.map((x) => ({ ...x, monto: Number(x.monto) }));
  const d = esMesActual() ? HOY.getDate() : 1;
  S.semana = Math.max(0, semanas().findIndex((w) => d >= w[0] && d <= w[1]));
}
let recargando = false, ultimaCarga = Date.now();
async function recargar() {
  if (recargando || !S.mes) return; recargando = true;
  try { await cargarTodo(S.mes.id); pintar(); ultimaCarga = Date.now(); } catch (e) { console.error(e); } finally { recargando = false; }
}

/* ========================= 4. CÁLCULOS ========================= */
const esSalida = (t) => t === "pagar" || t === "apartar";
const salidas = () => S.partidas.filter((x) => esSalida(x.tipo));
const ingresos = () => S.partidas.filter((x) => x.tipo === "entra");
const montoIng = (x) => (x.monto_real != null ? x.monto_real : x.monto);
const llego = (x) => x.monto_real != null;
const suma = (a) => a.reduce((s, x) => s + x.monto, 0);

function saldos() {
  const s = {}; let b = Number(S.mes.saldo_inicial) || 0;
  for (let d = 1; d <= DIM(); d++) { S.partidas.filter((x) => x.dia === d).forEach((x) => { if (x.tipo === "entra") b += montoIng(x); else if (esSalida(x.tipo)) b -= x.monto; }); s[d] = b; }
  return s;
}
/* Cada pago "cubre" lo que vence desde ese día hasta el día antes del siguiente pago */
function bloques() {
  const ing = ingresos().slice().sort((a, b) => a.dia - b.dia || a.orden - b.orden);
  const otros = S.partidas.filter((x) => x.tipo !== "entra");
  const bl = [];
  const primero = ing.length ? ing[0].dia : DIM() + 1;
  const antes = otros.filter((x) => x.dia < primero);
  if (antes.length || !ing.length) bl.push({ ini: true, dia: 1, hasta: Math.min(primero - 1, DIM()), items: antes });
  ing.forEach((x, i) => {
    const hasta = i + 1 < ing.length ? ing[i + 1].dia - 1 : DIM();
    if (i + 1 < ing.length && ing[i + 1].dia === x.dia) return bl.push({ ing: x, dia: x.dia, hasta: x.dia - 1, items: [], mismoDia: true });
    bl.push({ ing: x, dia: x.dia, hasta: Math.max(hasta, x.dia), items: otros.filter((o) => o.dia >= x.dia && o.dia <= Math.max(hasta, x.dia)) });
  });
  return bl;
}
function meta() {
  const ama = ingresos().filter((x) => x.grupo === "amazon");
  if (!ama.length) return null;
  const otrosIng = ingresos().filter((x) => x.grupo !== "amazon").reduce((s, x) => s + montoIng(x), 0);
  const yaEntro = ama.filter(llego).reduce((s, x) => s + x.monto_real, 0);
  const necesario = Math.max(0, suma(salidas()) - otrosIng);
  const falta = Math.max(0, necesario - yaEntro);
  const quedan = ama.filter((x) => !llego(x));
  const porMie = quedan.length ? Math.ceil((falta / quedan.length) * 100) / 100 : 0;
  return { ama, otrosIng, yaEntro, necesario, falta, quedan, porMie };
}
/* Semanas de lunes a domingo dentro del mes */
function semanas() {
  const w = []; let d = 1; const n = DIM();
  while (d <= n) { const hastaDom = (7 - fechaDe(d).getDay()) % 7; const fin = Math.min(d + hastaDom, n); w.push([d, fin]); d = fin + 1; }
  return w;
}
function claveDe(desc) { return String(desc).toLowerCase().replace(/[0-9#*\/\\.,:;_-]+/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 3).join(" "); }
function adivinar(desc, monto) {
  const r = S.reglas.get(claveDe(desc)); if (r) return r;
  const t = " " + String(desc).toLowerCase() + " ";
  if (monto > 0) return "ingreso";
  if (/transfer|traspaso|internal|to savings|from savings/.test(t)) return "nada";
  for (const [g, ps] of PALABRAS) if (ps.some((p) => t.includes(p))) return g;
  return "otro";
}

/* ========================= 5. PANTALLAS ========================= */
function renglon(x, conFecha) {
  if (x.tipo === "ojo") return `<div class="noteitem">📌 ${esc(x.concepto)}${x.nota ? `<div class="note">${esc(x.nota)}</div>` : ""}${conFecha ? `<div class="note">${nombreDia(x.dia)} · ${cuando(x.dia)}</div>` : ""}</div>`;
  const entra = x.tipo === "entra";
  const done = entra ? llego(x) : x.pagado;
  const late = !done && !entra && diasHasta(x.dia) < 0;
  const et = { pagar: "Pagar", apartar: "Apartar", entra: "Entra" }[x.tipo];
  const quien = !entra && x.pagado && x.pagado_por ? nombreDe(x.pagado_por) : "";
  return `<div class="item ${done ? "done" : ""} ${late ? "late" : ""}">
    ${entra ? `<button class="check" data-ing="${x.id}" aria-label="Escribir cuánto llegó de ${esc(x.concepto)}">${done ? "✓" : ""}</button>`
            : `<button class="check" data-id="${x.id}" aria-label="Marcar ${esc(x.concepto)} como pagado">${done ? "✓" : ""}</button>`}
    <div class="info"><div class="name">${esc(x.concepto)}</div>
      <span class="tag ${x.tipo}">${et}</span>${conFecha ? `<span class="tag cuando">${nombreDia(x.dia)} · ${cuando(x.dia)}</span>` : ""}
      ${late ? `<div class="note" style="color:var(--red);font-weight:600">⚠️ Ya pasó la fecha</div>` : ""}
      ${entra && done ? `<div class="note">Llegó de verdad (plan: ${money(x.monto)})</div>` : (x.nota ? `<div class="note">${esc(x.nota)}</div>` : "")}
      ${quien ? `<div class="quien">✓ Lo marcó ${esc(quien)}</div>` : ""}
    </div>
    <div class="amount ${entra ? "in" : ""}">${entra ? "+" : "−"}${money(entra ? montoIng(x) : x.monto)}</div></div>`;
}

function pintarCabecera() {
  const m = S.mes, i = S.meses.findIndex((x) => x.id === m.id);
  $("mesTitulo").textContent = nombreMes(m)[0].toUpperCase() + nombreMes(m).slice(1) + " " + m.anio;
  $("mesAnt").disabled = i <= 0; $("mesSig").disabled = i >= S.meses.length - 1;
}

function pintarInicio() {
  const pend = salidas().filter((x) => !x.pagado);
  const atras = pend.filter((x) => diasHasta(x.dia) < 0), hoyL = pend.filter((x) => diasHasta(x.dia) === 0);
  const pronto = pend.filter((x) => { const n = diasHasta(x.dia); return n > 0 && n <= 3; });
  const lista = (a) => a.map((x) => `${esc(x.concepto)} · ${money(x.monto)}`).join("<br>");
  let h = "";
  const ini = diasHasta(1);
  if (ini > 0) h += `<div class="card alert blue"><h3>${nombreMes(S.mes)[0].toUpperCase() + nombreMes(S.mes).slice(1)} empieza ${ini === 1 ? "mañana" : "en " + ini + " días"}</h3><div class="muted">El día 1 la cuenta conjunta debería tener al menos</div><div class="big">${money(S.mes.saldo_inicial)}</div></div>`;
  if (atras.length) h += `<div class="card alert red"><h3>⚠️ Se pasó la fecha (${atras.length})</h3><div class="big">${money(suma(atras))}</div><div class="muted">Si ya lo pagaron, márquenlo en “Por pago”.</div></div>`;
  if (hoyL.length) h += `<div class="card alert red"><h3>💸 HOY toca pagar</h3><div class="big">${money(suma(hoyL))}</div><div class="muted">${lista(hoyL)}</div></div>`;
  if (pronto.length) h += `<div class="card alert orange"><h3>⏰ En los próximos 3 días</h3><div class="big">${money(suma(pronto))}</div><div class="muted">${lista(pronto)}</div></div>`;
  if (!h && pend.length) { const s = pend.slice().sort((a, b) => a.dia - b.dia)[0];
    h = `<div class="card alert green"><h3>😌 Todo tranquilo</h3><div class="muted">Lo próximo es</div><div class="big">${esc(s.concepto)}</div><div class="muted">${nombreDia(s.dia)} · ${cuando(s.dia)} · ${money(s.monto)}</div></div>`; }
  if (!pend.length && salidas().length) h = `<div class="card alert green"><h3>🎉 ¡Mes pagado!</h3><div class="muted">Todos los pagos están marcados.</div></div>`;
  if (!S.partidas.length) h = `<div class="card alert blue"><h3>Este mes está vacío</h3><div class="muted">Vayan a ☰ Más → “Editar el plan” para agregar los pagos.</div></div>`;
  $("hero").innerHTML = h;

  const m = meta(); $("metaMini").hidden = !m;
  if (m) $("metaMini").innerHTML = `<div class="muted">🎯 Meta de Amazon</div>
    ${m.quedan.length ? `<div class="big">${money(m.porMie)} <span class="muted" style="font-size:16px">por miércoles</span></div>
    <div class="muted">Faltan ${money(m.falta)} en ${m.quedan.length} miércoles · próximo: ${nombreDia(m.quedan[0].dia)}</div>`
    : `<div class="big">${m.falta > 0 ? "Faltaron " + money(m.falta) : "✅ Cumplida"}</div>`}
    <div class="progress"><span style="width:${m.necesario ? Math.min(100, (m.yaEntro / m.necesario) * 100) : 100}%"></span></div>`;

  const prox = S.partidas.filter((x) => { const d = diasHasta(x.dia); return d >= 0 && d <= 7; });
  $("next7").innerHTML = prox.length ? prox.map((x) => renglon(x, true)).join("") : `<div class="empty">Nada en los próximos 7 días de este mes.</div>`;
}

function pintarPagos() {
  const s = saldos(); let h = "";
  bloques().forEach((b) => {
    if (b.mismoDia) { h += `<div class="card"><b>+${money(montoIng(b.ing))} ${esc(b.ing.concepto)}</b> · ${nombreDia(b.dia)}<div class="note">Llega el mismo día que el siguiente pago; se suma a ese.</div>
      <div class="real" style="margin-top:8px"><input type="text" inputmode="decimal" data-real="${b.ing.id}" placeholder="¿Cuánto llegó? (${b.ing.monto})" value="${llego(b.ing) ? b.ing.monto_real : ""}" style="width:100%"></div></div>`; return; }
    const sal = b.items.filter((x) => esSalida(x.tipo)), tot = suma(sal);
    const entra = b.ini ? 0 : montoIng(b.ing), dif = entra - tot;
    const pend = sal.filter((x) => !x.pagado).length;
    const head = b.ini
      ? `<div class="pago-head ini"><div class="muted">Antes del primer pago</div><div class="big">Saldo de la cuenta</div><div class="muted">Empieza con ${money(S.mes.saldo_inicial)}</div></div>`
      : `<div class="pago-head"><div class="muted">${nombreDia(b.dia)} de ${nombreMes(S.mes)} · ${cuando(b.dia)}</div>
        <div class="big">+${money(entra)} ${esc(b.ing.concepto)}</div>
        <div class="real"><label for="r-${b.ing.id}">¿Cuánto llegó de verdad?</label>
          <input type="text" inputmode="decimal" id="r-${b.ing.id}" data-real="${b.ing.id}" placeholder="${b.ing.monto}" value="${llego(b.ing) ? b.ing.monto_real : ""}"></div></div>`;
    let cuerpo = "", ult = 0;
    b.items.forEach((x) => { if (x.dia !== ult) { cuerpo += `<div class="daylabel">${nombreDia(x.dia)}</div>`; ult = x.dia; } cuerpo += renglon(x, false); });
    if (!b.items.length) cuerpo = `<div class="empty">Nada que pagar con este. ¡Queda de colchón!</div>`;
    const rango = b.hasta > b.dia ? `${nombreDia(b.dia)} al ${nombreDia(b.hasta).toLowerCase()}` : nombreDia(b.dia);
    h += `<div class="pago">${head}<div class="pago-body">
      <div class="note" style="margin-top:10px">Cubre: ${rango}${pend ? ` · faltan ${pend} por marcar` : (sal.length ? " · ✓ todo marcado" : "")}</div>
      ${cuerpo}
      <div class="resumen">
        ${b.ini ? "" : `<div class="row"><span>Entra</span><b class="pos">+${money(entra)}</b></div>`}
        <div class="row"><span>Hay que cubrir</span><b class="neg">−${money(tot)}</b></div>
        ${b.ini ? "" : `<div class="row total"><span>${dif >= 0 ? "Sobra para lo siguiente" : "Se completa con lo que había"}</span><b class="${dif >= 0 ? "pos" : "neg"}">${money(dif)}</b></div>`}
        <div class="row"><span class="muted">En la cuenta al día ${b.hasta}</span><b class="muted">${money(s[b.hasta])}</b></div>
      </div></div></div>`;
  });
  $("pagosList").innerHTML = h || `<div class="card empty">No hay pagos en este mes todavía.</div>`;
}

function pintarMeta() {
  const m = meta();
  if (!m) { $("metaFull").innerHTML = `<div class="card empty">Este mes no tiene ingresos de Amazon en el plan.<br>Agréguenlos en ☰ Más → “Editar el plan”, con la categoría “Ingreso Amazon”.</div>`; return; }
  let h = `<div class="card alert green"><h3>🎯 Meta de Amazon</h3>
    ${m.quedan.length ? `<div class="muted">Para cubrir todo el mes, cada miércoles deben entrar</div><div class="big">${money(m.porMie)}</div>
      <div class="muted">Quedan ${m.quedan.length} miércoles · faltan ${money(m.falta)} en total</div>`
    : `<div class="big">${m.falta > 0 ? "Faltaron " + money(m.falta) : "✅ ¡Cumplida!"}</div>`}</div>
  <div class="card"><b>Cómo sale la cuenta</b>
    <div class="row"><span>Pagos y reservas del mes</span><b>${money(suma(salidas()))}</b></div>
    <div class="row"><span>Menos otros ingresos (KEB…)</span><b class="pos">−${money(m.otrosIng)}</b></div>
    <div class="row total"><span>Amazon tiene que aportar</span><b>${money(m.necesario)}</b></div>
    <div class="row"><span>Ya entró de Amazon</span><b class="pos">−${money(m.yaEntro)}</b></div>
    <div class="row total"><span>Falta</span><b class="neg">${money(m.falta)}</b></div>
    <div class="progress"><span style="width:${m.necesario ? Math.min(100, (m.yaEntro / m.necesario) * 100) : 100}%"></span></div></div>
  <h2>Cada miércoles</h2><div class="card">`;
  m.ama.forEach((x) => {
    h += `<div class="item"><div class="info"><div class="name">${nombreDia(x.dia)}</div>
      <div class="note">${llego(x) ? "✅ Llegó" : cuando(x.dia) + " · meta " + money(m.porMie)}</div></div>
      <input type="text" inputmode="decimal" data-real="${x.id}" placeholder="¿Cuánto llegó?" value="${llego(x) ? x.monto_real : ""}" style="width:150px"></div>`;
  });
  h += `</div>`;
  const otros = ingresos().filter((x) => x.grupo !== "amazon");
  if (otros.length) {
    h += `<h2>Otros ingresos</h2><div class="card">` + otros.map((x) => `<div class="item"><div class="info"><div class="name">${esc(x.concepto)} · ${nombreDia(x.dia)}</div>
      <div class="note">Estimado ${money(x.monto)} · ${cuando(x.dia)}</div></div>
      <input type="text" inputmode="decimal" data-real="${x.id}" placeholder="Real" value="${llego(x) ? x.monto_real : ""}" style="width:150px"></div>`).join("") + `</div>`;
  }
  h += `<p class="muted" style="text-align:center">Escriban lo que llegó a la cuenta conjunta. La meta se recalcula sola.</p>`;
  $("metaFull").innerHTML = h;
}

function pintarGastos() {
  const W = semanas(); if (S.semana >= W.length) S.semana = 0;
  $("semanas").innerHTML = W.map((w, i) => `<button class="chip ${i === S.semana ? "on" : ""}" data-sem="${i}">${w[0]}–${w[1]} ${nombreMes(S.mes).slice(0, 3)}</button>`).join("");
  const [a, b] = W[S.semana];
  const movs = S.movs.filter((m) => { const d = diaDeISO(m.fecha); return d && d >= a && d <= b; });
  const gastos = movs.filter((m) => m.monto < 0 && m.categoria !== "nada" && m.categoria !== "ingreso");
  $("movCount").textContent = S.movs.length ? `${S.movs.length} movimientos de ${nombreMes(S.mes)} guardados` : `Todavía no hay movimientos de ${nombreMes(S.mes)}`;

  const plan = {}, real = {};
  salidas().filter((x) => x.dia >= a && x.dia <= b).forEach((x) => { const g = GRUPOS[x.grupo] ? x.grupo : "otro"; plan[g] = (plan[g] || 0) + x.monto; });
  gastos.forEach((m) => { const g = GRUPOS[m.categoria] ? m.categoria : "otro"; real[g] = (real[g] || 0) - m.monto; });
  const totPlan = Object.values(plan).reduce((s, v) => s + v, 0), totReal = Object.values(real).reduce((s, v) => s + v, 0);
  const fuera = Object.keys(real).filter((g) => !GRUPOS[g].plan).reduce((s, g) => s + real[g], 0);

  let h = "";
  if (!movs.length) h = `<div class="card empty">📭 No hay movimientos de esta semana.<br>Suban el archivo del banco o anoten un gasto.</div>`;
  else {
    h += `<div class="card alert ${fuera > 0 ? "orange" : "green"}"><h3>${fuera > 0 ? "⚠️ Gastos fuera del plan" : "✅ Dentro del plan"}</h3>
      <div class="big">${money(fuera)}</div><div class="muted">Gastado de verdad: ${money(totReal)} · Plan de la semana: ${money(totPlan)}</div></div>`;
    const gr = Object.keys(GRUPOS).filter((g) => g !== "ingreso" && g !== "nada" && (plan[g] || real[g]));
    h += `<div class="card"><table><thead><tr><th>Tipo</th><th>Plan</th><th>Real</th><th>De más</th></tr></thead><tbody>`
      + gr.map((g) => { const p = plan[g] || 0, r = real[g] || 0, d = r - p;
        return `<tr class="${d > 0.5 ? "over" : ""}"><td>${GRUPOS[g].n}</td><td>${money(p)}</td><td>${money(r)}</td><td>${d > 0.5 ? money(d) : "—"}</td></tr>`; }).join("")
      + `</tbody></table><div class="note" style="margin-top:8px">“Plan” es lo que dice el calendario para esta semana. Las reservas como petrol son aproximadas.</div></div>`;
    h += `<h2>Movimientos de la semana</h2><div class="card">` + movs.slice().sort((x, y) => (x.fecha < y.fecha ? -1 : 1)).map((m) => `
      <div class="mov"><div class="top"><div><div class="desc">${esc(m.descripcion)}</div>
        <div class="note">${nombreDia(diaDeISO(m.fecha))}${m.subido_por && nombreDe(m.subido_por) ? " · subió " + esc(nombreDe(m.subido_por)) : ""}${m.origen ? " · " + esc(m.origen) : ""}</div></div>
        <div class="amount ${m.monto > 0 ? "in" : ""}">${m.monto > 0 ? "+" : ""}${money(m.monto)}</div></div>
        <div class="acciones"><select data-mov="${m.id}" aria-label="Tipo de gasto">${Object.keys(GRUPOS).map((g) => `<option value="${g}" ${g === m.categoria ? "selected" : ""}>${GRUPOS[g].n}</option>`).join("")}</select>
        <button class="borrar" data-borrar-mov="${m.id}" aria-label="Borrar movimiento">🗑</button></div></div>`).join("") + `</div>
      <p class="muted" style="text-align:center">¿Adivinó mal el tipo? Cámbienlo y la próxima vez lo pone solo.</p>`;
  }
  $("semanaRes").innerHTML = h;
}

function pintarMas() {
  $("yoNombre").textContent = S.yo.nombre; $("yoEmail").textContent = DB.demo ? "Modo demostración" : S.yo.email;
  $("btnSalir").hidden = DB.demo; $("btnClave").closest("details").hidden = DB.demo;
}

function pintar() {
  if (!S.mes) return;
  pintarCabecera(); pintarInicio(); pintarPagos(); pintarMeta(); pintarGastos(); pintarMas();
}

/* ---------- Temas ---------- */
function ponerTema(t) {
  document.documentElement.dataset.tema = t;
  const c = TEMAS.find((x) => x[0] === t) || TEMAS[0];
  const mt = document.querySelector("meta[name=theme-color]"); if (mt) mt.content = c[2].startsWith("#") ? c[2] : (t === "noche" ? "#3b1f4f" : "#9b2f9e");
  try { localStorage.setItem("cuentas-tema", t); } catch (e) {}
  $("temas").innerHTML = TEMAS.map(([id, n, h, b]) => `<button class="tema ${id === t ? "on" : ""}" data-tema-btn="${id}" aria-label="Tema ${n}">
    <div class="muestra" style="background:${h}"><i style="background:${b}"></i></div><span>${n}</span></button>`).join("");
}

/* ========================= 6. ACCIONES ========================= */
const partida = (id) => S.partidas.find((x) => x.id === id);

function marcarPagado(id) {
  const x = partida(id); const nuevo = !x.pagado;
  const cambios = { pagado: nuevo, pagado_por: nuevo ? S.yo.user_id : null, pagado_en: nuevo ? new Date().toISOString() : null };
  Object.assign(x, cambios); pintar();
  if (nuevo && navigator.vibrate) navigator.vibrate(30);
  guardarEnNube(DB.actualizarPartida(id, cambios), nuevo ? "✓ ¡Pagado! Toquen otra vez para deshacer" : "Desmarcado ↩️");
}
function ponerReal(id, valor) {
  const x = partida(id); const v = String(valor).trim() === "" ? null : aNum(valor);
  if (String(valor).trim() !== "" && v === null) { toast("Ese número no se entiende ☝️"); return; }
  x.monto_real = v === null ? null : Math.abs(v); pintar();
  guardarEnNube(DB.actualizarPartida(id, { monto_real: x.monto_real }), x.monto_real === null ? "Borrado" : "✓ Guardado. Todo se recalculó");
}
function cambiarCategoria(id, cat) {
  const m = S.movs.find((x) => x.id === id); if (!m) return;
  m.categoria = cat; S.reglas.set(claveDe(m.descripcion), cat); pintarGastos();
  guardarEnNube(Promise.all([DB.actualizarMovimiento(id, { categoria: cat }), DB.guardarRegla(claveDe(m.descripcion), cat)]), "✓ Cambiado. La próxima vez lo pongo solo");
}
function borrarMov(id, btn) {
  confirmarDosToques(btn, "¿?", () => {
    S.movs = S.movs.filter((x) => x.id !== id); pintarGastos();
    guardarEnNube(DB.borrarMovimiento(id), "Movimiento borrado");
  });
}

/* ---------- Archivo del banco (CSV) ---------- */
function partir(linea, sep) { const out = []; let cur = "", q = false;
  for (let i = 0; i < linea.length; i++) { const c = linea[i];
    if (c === '"') { if (q && linea[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === sep && !q) { out.push(cur.trim()); cur = ""; } else cur += c; }
  out.push(cur.trim()); return out; }
function aFecha(s) {
  let m = String(s).match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return iso(y, +m[2], +m[1]); }
  m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
function leerCSV(texto, origen) {
  const lineas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lineas.length) return [];
  const sep = (lineas[0].match(/;/g) || []).length > (lineas[0].match(/,/g) || []).length ? ";" : ",";
  let filas = lineas.map((l) => partir(l, sep)), head = null;
  if (!filas[0].some((c) => aFecha(c))) { head = filas[0].map((c) => c.toLowerCase()); filas = filas.slice(1); }
  const col = (rx) => (head ? head.findIndex((h) => rx.test(h)) : -1);
  const cMonto = col(/^(amount|monto|importe|valor)/), cDeb = col(/debit|débito|debito|withdraw|cargo/), cCred = col(/credit|crédito|credito|deposit|abono/);
  const cDesc = col(/desc|narrat|detail|concepto|memo|particular|transaction/), cBal = col(/balance|saldo/);
  const vistos = {}; const out = [];
  filas.forEach((f) => {
    const iF = f.findIndex((c) => aFecha(c)); if (iF < 0) return;
    const fecha = aFecha(f[iF]);
    let monto = null;
    if (cMonto >= 0) monto = aNum(f[cMonto]);
    else if (cDeb >= 0 || cCred >= 0) { const d = aNum(f[cDeb]), c = aNum(f[cCred]); monto = c ? Math.abs(c) : (d ? -Math.abs(d) : null); }
    else { const iN = f.findIndex((c, i) => i !== iF && i !== cBal && aNum(c) !== null && !/[a-z]{3}/i.test(c)); monto = iN >= 0 ? aNum(f[iN]) : null; }
    if (monto === null || monto === 0) return;
    let desc = cDesc >= 0 ? f[cDesc] : f.filter((c, i) => i !== iF && aNum(c) === null).sort((x, y) => y.length - x.length)[0] || "Movimiento";
    desc = desc.replace(/\s+/g, " ").trim().slice(0, 120) || "Movimiento";
    const base = fecha + "|" + monto.toFixed(2) + "|" + desc.toLowerCase();
    vistos[base] = (vistos[base] || 0) + 1;
    out.push({ fecha, monto: Math.round(monto * 100) / 100, descripcion: desc, categoria: adivinar(desc, monto), origen, huella: base + "#" + vistos[base] });
  });
  return out;
}
async function subirArchivos(files) {
  let filas = [];
  for (const f of files) filas = filas.concat(leerCSV(await f.text(), f.name.replace(/\.[^.]+$/, "").slice(0, 40)));
  if (!filas.length) { toast("No encontré movimientos en ese archivo. ¿Es el CSV del banco?"); return; }
  sync("Subiendo…");
  try {
    const n = await DB.insertarMovimientos(filas);
    await cargarMes(); pintar();
    const delMes = filas.filter((x) => diaDeISO(x.fecha)).length;
    toast(n ? `✓ ${n} movimientos nuevos${delMes < filas.length ? ` (algunos son de otros meses: se ven al cambiar de mes)` : ""}` : "Ya estaban todos subidos 👍");
    sync("✓ Guardado");
  } catch (e) { console.error(e); toast("⚠️ No se pudo subir. Revisen el internet."); sync(""); }
}
async function anotarAMano() {
  const v = aNum($("mMonto").value), f = $("mFecha").value;
  if (!v || !f) { toast("Falta el monto o la fecha ☝️"); return; }
  const cat = $("mCat").value;
  const desc = $("mDesc").value.trim() || GRUPOS[cat].n.slice(2).trim();
  const fila = { fecha: f, monto: -Math.abs(v), descripcion: desc, categoria: cat, origen: "A mano", huella: "mano|" + Date.now() + "|" + Math.random().toString(36).slice(2, 7) };
  cerrar("manoSheet"); $("mMonto").value = ""; $("mDesc").value = "";
  sync("Guardando…");
  try { await DB.insertarMovimientos([fila]); await cargarMes(); const d = diaDeISO(f); if (d) S.semana = Math.max(0, semanas().findIndex((w) => d >= w[0] && d <= w[1])); pintar(); toast("✓ Gasto anotado"); sync("✓ Guardado"); }
  catch (e) { console.error(e); toast("⚠️ No se guardó. Revisen el internet."); sync(""); }
}

/* ---------- Editor del plan ---------- */
let editando = null;
function abrirPlan() {
  $("pMes").textContent = nombreMes(S.mes) + " " + S.mes.anio;
  $("pSaldo").value = S.mes.saldo_inicial;
  let h = "", ult = 0;
  S.partidas.forEach((x) => {
    h += `<div class="plan-item" data-editar="${x.id}"><div class="dia">${x.dia}</div><div class="info"><div class="name" style="font-size:17px">${esc(x.concepto)}</div>
      <span class="tag ${x.tipo === "ojo" ? "cuando" : x.tipo}">${{ pagar: "Pagar", apartar: "Apartar", entra: "Entra", ojo: "Ojo" }[x.tipo]}</span></div>
      <div class="amount ${x.tipo === "entra" ? "in" : ""}">${x.tipo === "ojo" ? "" : money(x.monto)}</div></div>`;
  });
  $("pLista").innerHTML = `<div class="card" style="padding:4px 14px">${h || '<div class="empty">Todavía no hay nada en el plan.</div>'}</div>`;
  abrir("planSheet");
}
function abrirPartida(id) {
  editando = id ? partida(id) : null;
  const x = editando || { dia: esMesActual() ? HOY.getDate() : 1, concepto: "", monto: "", tipo: "pagar", grupo: "fijos", nota: "" };
  $("eTitulo").textContent = editando ? "Editar" : "Agregar al plan";
  $("eDia").max = DIM(); $("eDia").value = x.dia; $("eMonto").value = x.monto; $("eConcepto").value = x.concepto;
  $("eTipo").value = x.tipo; $("eGrupo").value = x.grupo || "otro"; $("eNota").value = x.nota || "";
  $("eBorrar").hidden = !editando; abrir("partidaSheet"); if (!editando) $("eConcepto").focus();
}
async function guardarPartida() {
  const dia = parseInt($("eDia").value, 10), concepto = $("eConcepto").value.trim(), tipo = $("eTipo").value;
  const monto = tipo === "ojo" ? 0 : aNum($("eMonto").value);
  if (!dia || dia < 1 || dia > DIM()) { toast(`El día tiene que ser entre 1 y ${DIM()}`); return; }
  if (!concepto) { toast("Escriban qué es ☝️"); return; }
  if (tipo !== "ojo" && (monto === null || monto < 0)) { toast("Falta el monto ☝️"); return; }
  let grupo = $("eGrupo").value; if (tipo === "entra" && !["amazon", "keb", "ingreso"].includes(grupo)) grupo = "ingreso";
  const datos = { dia, concepto, monto: Math.abs(monto || 0), tipo, grupo: tipo === "ojo" ? null : grupo, nota: $("eNota").value.trim() || null };
  cerrar("partidaSheet");
  try {
    sync("Guardando…");
    if (editando) await DB.actualizarPartida(editando.id, datos);
    else await DB.crearPartidas([{ ...datos, mes_id: S.mes.id, orden: S.partidas.length }]);
    await cargarMes(); pintar(); abrirPlan(); toast(editando ? "✓ Cambiado" : "✓ Agregado al plan"); sync("✓ Guardado");
  } catch (e) { console.error(e); toast("⚠️ No se guardó. Revisen el internet."); sync(""); }
}
/* Copia el plan a otro mes. Lo semanal (4+ veces, siempre el mismo día de la semana,
   como Amazon los miércoles o la renta los lunes) se repite ese día de la semana en el mes nuevo;
   lo demás queda en el mismo número de día. Las fechas "ojo" no se copian. */
function copiarPlan(partidas, anio, mes) {
  const dimN = diasDelMes(anio, mes), out = [];
  const dow = (d) => new Date(S.mes.anio, S.mes.mes - 1, d).getDay();
  const grupos = {};
  partidas.filter((x) => x.tipo !== "ojo").forEach((x) => { const k = x.concepto.toLowerCase() + "|" + x.tipo; (grupos[k] = grupos[k] || []).push(x); });
  Object.values(grupos).forEach((lista) => {
    const dias = new Set(lista.map((x) => dow(x.dia)));
    if (lista.length >= 4 && dias.size === 1) {
      const wd = [...dias][0], base = lista[0];
      for (let d = 1; d <= dimN; d++) if (new Date(anio, mes - 1, d).getDay() === wd)
        out.push({ dia: d, concepto: base.concepto, monto: base.monto, tipo: base.tipo, grupo: base.grupo, nota: base.nota });
    } else lista.forEach((x) => out.push({ dia: Math.min(x.dia, dimN), concepto: x.concepto, monto: x.monto, tipo: x.tipo, grupo: x.grupo, nota: x.nota }));
  });
  return out.sort((x, y) => x.dia - y.dia);
}
async function crearMesSiguiente(btn) {
  const a = S.mes.mes === 12 ? S.mes.anio + 1 : S.mes.anio, m = S.mes.mes === 12 ? 1 : S.mes.mes + 1;
  const ya = S.meses.find((x) => x.anio === a && x.mes === m);
  if (ya) { await irAMes(ya.id); toast(`${MESES[m - 1]} ya existía, ahí lo tienen`); irA("inicio"); return; }
  confirmarDosToques(btn, `¿Crear ${MESES[m - 1]} copiando este mes?`, async () => {
    sync("Creando…");
    try {
      const fin = saldos()[DIM()];
      const nuevo = await DB.crearMes(a, m, Math.round(fin * 100) / 100);
      const copia = copiarPlan(S.partidas, a, m).map((x, i) => ({ ...x, mes_id: nuevo.id, orden: i }));
      if (copia.length) await DB.crearPartidas(copia);
      await irAMes(nuevo.id); irA("inicio");
      toast(`✓ ${MESES[m - 1]} creado. Revisen los días y montos en “Editar el plan”`); sync("✓ Guardado");
    } catch (e) { console.error(e); toast("⚠️ No se pudo crear el mes."); sync(""); }
  });
}
async function irAMes(id) {
  $("pantallaCarga").hidden = false;
  try { await cargarTodo(id); pintar(); } finally { $("pantallaCarga").hidden = true; }
}

/* ---------- Descargas (avisos y exportar) ---------- */
async function descargar(nombre, texto, tipo) {
  if (window.claude && window.claude.use) {
    try { const dl = await window.claude.use("downloads"); if (dl) { await dl.save({ filename: nombre, data: new Blob([texto], { type: tipo }) }); return true; } } catch (e) { return false; }
  }
  try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true; } catch (e) { return false; }
}
function ics() {
  const pad = (n) => String(n).padStart(2, "0"), f = (d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  const e = (s) => String(s).replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");
  const tr = []; if ($("a2").checked) tr.push("-P1DT15H"); if ($("a1").checked) tr.push("-PT15H"); if ($("a0").checked) tr.push("PT8H");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Cuentas de la casa//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Pagos de la casa"];
  const st = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  for (let d = 1; d <= DIM(); d++) {
    const sal = salidas().filter((x) => x.dia === d), ojos = S.partidas.filter((x) => x.dia === d && x.tipo === "ojo"), ing = ingresos().filter((x) => x.dia === d);
    if (!sal.length && !ojos.length) continue;
    const tit = sal.length ? `💸 Pagos: ${money(suma(sal))} (${sal.map((x) => x.concepto).join(", ")})` : `📌 ${ojos.map((x) => x.concepto).join(" · ")}`;
    const desc = [...ing.map((x) => `💰 Entra ${x.concepto}: ${money(x.monto)}`), ...sal.map((x) => `• ${x.concepto}: ${money(x.monto)}${x.tipo === "apartar" ? " (apartar, aprox.)" : ""}${x.nota ? " — " + x.nota : ""}`), ...ojos.map((x) => "📌 " + x.concepto)].join("\n") + "\n\nCuando paguen, márquenlo en la app de cuentas.";
    L.push("BEGIN:VEVENT", `UID:cuentas-${S.mes.anio}${pad(S.mes.mes)}${pad(d)}@cuentas-casa`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${f(fechaDe(d))}`, `DTEND;VALUE=DATE:${f(fechaDe(d + 1))}`, `SUMMARY:${e(tit)}`, `DESCRIPTION:${e(desc)}`, "TRANSP:TRANSPARENT");
    if (sal.length) tr.forEach((t) => L.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${e(tit)}`, `TRIGGER:${t}`, "END:VALARM"));
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR"); return L.join("\r\n");
}
function exportarCSV() {
  const c = (s) => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
  const filas = [["Fecha", "Descripción", "Monto", "Categoría", "Subió", "Origen"].join(",")]
    .concat(S.movs.map((m) => [m.fecha, c(m.descripcion), m.monto.toFixed(2), c((GRUPOS[m.categoria] || {}).n || m.categoria), c(nombreDe(m.subido_por)), c(m.origen)].join(",")));
  return "\uFEFF" + filas.join("\r\n");
}

/* ---------- Eventos ---------- */
function conectarEventos() {
  document.addEventListener("click", (e) => {
    const t = e.target;
    const c = t.closest(".check[data-id]"); if (c) return marcarPagado(c.dataset.id);
    const ci = t.closest(".check[data-ing]");
    if (ci) { const x = partida(ci.dataset.ing);
      if (llego(x)) return ponerReal(x.id, "");
      irA("pagos"); const inp = document.querySelector(`#pagosList [data-real="${x.id}"]`); if (inp) { inp.scrollIntoView({ block: "center" }); inp.focus(); } toast("Escriban cuánto llegó 👇"); return; }
    const nb = t.closest("nav button"); if (nb) return irA(nb.dataset.v);
    const ch = t.closest("[data-sem]"); if (ch) { S.semana = +ch.dataset.sem; return pintarGastos(); }
    const bm = t.closest("[data-borrar-mov]"); if (bm) return borrarMov(bm.dataset.borrarMov, bm);
    const tb = t.closest("[data-tema-btn]"); if (tb) { ponerTema(tb.dataset.temaBtn); return toast("🎨 ¡Listo! Colores cambiados"); }
    const ed = t.closest("[data-editar]"); if (ed) return abrirPartida(ed.dataset.editar);
    const ce = t.closest("[data-cerrar]"); if (ce) return ce.closest(".overlay").classList.remove("on");
    if (t.classList.contains("overlay") && t.id !== "welcome") t.classList.remove("on");
  });
  document.addEventListener("change", (e) => {
    const r = e.target.closest("[data-real]"); if (r) return ponerReal(r.dataset.real, r.value);
    const s = e.target.closest("[data-mov]"); if (s) return cambiarCategoria(s.dataset.mov, s.value);
  });
  $("mesAnt").onclick = () => { const i = S.meses.findIndex((x) => x.id === S.mes.id); if (i > 0) irAMes(S.meses[i - 1].id); };
  $("mesSig").onclick = () => { const i = S.meses.findIndex((x) => x.id === S.mes.id); if (i < S.meses.length - 1) irAMes(S.meses[i + 1].id); };
  $("hTema").onclick = () => { irA("mas"); $("tituloTemas").scrollIntoView({ block: "start" }); };
  $("btnCsv").onclick = () => $("csv").click();
  $("csv").onchange = async (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) await subirArchivos(f); };
  $("mCat").innerHTML = ["comida", "impre", "mercado", "comb", "otro"].map((g) => `<option value="${g}">${GRUPOS[g].n}</option>`).join("");
  $("btnMano").onclick = () => { $("mFecha").value = iso(S.mes.anio, S.mes.mes, esMesActual() ? HOY.getDate() : 1); abrir("manoSheet"); $("mMonto").focus(); };
  $("mOk").onclick = anotarAMano;
  $("eGrupo").innerHTML = Object.entries(GRUPOS_PLAN).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
  $("eTipo").onchange = () => { const t = $("eTipo").value; if (t === "entra") $("eGrupo").value = "amazon"; $("eMonto").disabled = t === "ojo"; };
  $("btnPlan").onclick = abrirPlan;
  $("pAgregar").onclick = () => abrirPartida(null);
  $("pSaldo").onchange = () => { const v = aNum($("pSaldo").value); if (v === null) return toast("Ese número no se entiende ☝️");
    S.mes.saldo_inicial = v; pintar(); guardarEnNube(DB.actualizarMes(S.mes.id, { saldo_inicial: v }), "✓ Saldo guardado"); };
  $("eOk").onclick = guardarPartida;
  $("eBorrar").onclick = (e) => confirmarDosToques(e.currentTarget, "¿Seguro? Toquen otra vez", async () => {
    const id = editando.id; cerrar("partidaSheet");
    try { await DB.borrarPartida(id); await cargarMes(); pintar(); abrirPlan(); toast("Borrado del plan"); } catch (err) { toast("⚠️ No se pudo borrar."); }
  });
  $("btnMesSig").onclick = (e) => crearMesSiguiente(e.currentTarget);
  $("dl").onclick = async () => {
    if (!["a2", "a1", "a0"].some((i) => $(i).checked)) return toast("Elijan al menos un aviso ☝️");
    toast((await descargar(`avisos-${nombreMes(S.mes)}.ics`, ics(), "text/calendar")) ? "📲 Ahora ábranlo y toquen “Agregar”" : "No se descargó. Intenten otra vez.");
  };
  $("btnExport").onclick = async () => toast((await descargar(`movimientos-${nombreMes(S.mes)}-${S.mes.anio}.csv`, exportarCSV(), "text/csv")) ? "✓ Descargado" : "No se pudo descargar");
  $("btnSalir").onclick = async () => { await DB.salir(); location.reload(); };
  $("btnClave").onclick = () => abrirClave(false);
  $("cOk").onclick = async () => {
    const c = $("cClave").value, c2 = $("cClave2").value;
    if (c.length < 8) { $("cError").textContent = "Mínimo 8 letras o números."; return; }
    if (c !== c2) { $("cError").textContent = "Las dos contraseñas no son iguales."; return; }
    $("cOk").disabled = true; $("cOk").textContent = "Guardando…";
    try {
      await DB.cambiarClave(c); cerrar("claveSheet"); $("cClave").value = $("cClave2").value = ""; $("cError").textContent = "";
      toast("✓ Contraseña cambiada. Ya pueden usarla.");
      if (S.recuperando) { S.recuperando = false; if (!S.yo) { const yo = await DB.sesion(); if (yo) await entrarApp(yo); } }
    } catch (e) {
      const m = String((e && e.message) || e);
      $("cError").textContent = /same|different from the old/i.test(m) ? "Usen una contraseña distinta a la anterior."
        : /session|jwt|expired/i.test(m) ? "El enlace venció. Pidan otro con “¿Olvidaste tu contraseña?”."
        : /weak|at least/i.test(m) ? "Esa contraseña es muy fácil. Usen una más larga." : "No se pudo cambiar. Intenten otra vez.";
    } finally { $("cOk").disabled = false; $("cOk").textContent = "Guardar"; }
  };
  $("wok").onclick = () => { cerrar("welcome"); try { localStorage.setItem("cuentas-bienvenida", "1"); } catch (e) {} };
  /* Al volver a la app, traer lo nuevo */
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - ultimaCarga > 20000) recargar(); });
}

/* ========================= 7. ARRANQUE ========================= */
function abrirClave(recuperando) {
  $("cTitulo").textContent = recuperando ? "🔑 Creen su nueva contraseña" : "🔑 Nueva contraseña";
  $("cTexto").textContent = recuperando ? "Llegaron desde el correo. Escriban una contraseña nueva (mínimo 8 letras o números) y toquen Guardar." : "Mínimo 8 letras o números.";
  $("cError").textContent = ""; abrir("claveSheet"); setTimeout(() => $("cClave").focus(), 150);
}
/* Lee lo que trae el enlace del correo (#type=recovery o un error) antes de que se borre */
function leerEnlaceCorreo() {
  const h = new URLSearchParams(location.hash.replace(/^#/, "")), q = new URLSearchParams(location.search);
  const tipo = h.get("type") || q.get("type");
  const error = h.get("error_code") || h.get("error") || q.get("error_code") || q.get("error");
  const desc = h.get("error_description") || q.get("error_description") || "";
  return { recuperacion: tipo === "recovery", error: error ? (error + " " + desc) : "" };
}
function limpiarEnlace() { try { const u = new URL(location.href); ["error", "error_code", "error_description", "type", "code"].forEach((k) => u.searchParams.delete(k)); history.replaceState(null, "", u.pathname + u.search); } catch (e) {} }
function mostrar(p) { ["pantallaCarga", "pantallaLogin", "pantallaApp"].forEach((id) => ($(id).hidden = id !== p)); }
function errorLogin(e) {
  const m = String((e && e.message) || e);
  if (m === "SIN_HOGAR") return "Tu usuario todavía no está en ningún hogar. Pídele a quien te instaló la app que te agregue.";
  if (/invalid login|invalid credentials/i.test(m)) return "Correo o contraseña incorrectos.";
  if (/email not confirmed/i.test(m)) return "Falta confirmar el correo.";
  if (/fetch|network/i.test(m)) return "Sin conexión a internet.";
  if (/permission denied|42501/i.test(m)) return "Entró, pero la base de datos no da permiso para leer. Falta correr la parte de “Permisos” de 1-esquema.sql.";
  if (/does not exist|42P01|PGRST/i.test(m)) return "Entró, pero faltan tablas en la base de datos. Corran 1-esquema.sql.";
  return "No se pudo entrar. Intenten otra vez.";
}
async function entrarApp(yo) {
  S.yo = yo;
  await cargarTodo();
  if (!S.mes) { mostrar("pantallaApp"); $("hero").innerHTML = `<div class="card alert blue"><h3>Todavía no hay meses</h3><div class="muted">Corran el archivo de datos iniciales en Supabase.</div></div>`; return; }
  $("bandaDemo").hidden = !DB.demo;
  $("hogarNombre").textContent = DB.demo ? "Kevin y Daniela · Demostración" : "Hola, " + yo.nombre;
  $("wTitulo").textContent = "👋 ¡Hola, " + yo.nombre + "!";
  pintar(); mostrar("pantallaApp");
  let visto = false; try { visto = localStorage.getItem("cuentas-bienvenida") === "1"; } catch (e) {}
  if (!visto) abrir("welcome");
  DB.escuchar(() => { clearTimeout(window.__rt); window.__rt = setTimeout(recargar, 600); });
}
async function arrancar() {
  let tema = "verde"; try { tema = localStorage.getItem("cuentas-tema") || "verde"; } catch (e) {}
  ponerTema(tema);
  conectarEventos();
  try { DB = await window.Datos.iniciar(); }
  catch (e) { console.error(e); $("pantallaCarga").innerHTML = "⚠️ No se pudo conectar. Revisen el internet y vuelvan a abrir la app."; return; }
  const enlace = leerEnlaceCorreo();
  if (enlace.recuperacion) S.recuperando = true;
  DB.alCambiarSesion((ev) => { if (ev === "PASSWORD_RECOVERY") { S.recuperando = true; abrirClave(true); } });
  $("lVer").onclick = () => {
    const c = $("lClave"), ver = c.type === "password";
    c.type = ver ? "text" : "password"; $("lVer").classList.toggle("on", ver);
    $("lVer").setAttribute("aria-label", ver ? "Ocultar contraseña" : "Mostrar contraseña"); c.focus();
  };
  $("formLogin").onsubmit = async (e) => {
    e.preventDefault(); $("lError").textContent = "";
    if (!$("lEmail").value.trim()) { $("lError").textContent = "Escriban su correo."; return $("lEmail").focus(); }
    if (!$("lClave").value) { $("lError").textContent = "Escriban su contraseña."; return $("lClave").focus(); }
    $("lBtn").disabled = true; $("lBtn").textContent = "Entrando…";
    try { await entrarApp(await DB.entrar($("lEmail").value.trim(), $("lClave").value)); }
    catch (err) { $("lError").textContent = errorLogin(err); }
    finally { $("lBtn").disabled = false; $("lBtn").textContent = "Entrar"; }
  };
  $("lOlvide").onclick = async () => {
    const em = $("lEmail").value.trim(); if (!em) { $("lError").textContent = "Escriban su correo arriba primero."; return; }
    $("lOlvide").disabled = true;
    try {
      await DB.recuperarClave(em); $("lError").textContent = "";
      $("lError").innerHTML = `<span style="color:var(--green)">📧 Si ${esc(em)} está registrado, le llegó un correo con un enlace. Ábranlo en este mismo teléfono. Revisen también “Spam”.</span>`;
    } catch (err) {
      const m = String((err && err.message) || err);
      $("lError").textContent = /rate limit|too many|seconds/i.test(m) ? "Ya se mandó un correo hace poco. Esperen unos minutos y vuelvan a intentar."
        : /not authorized|not allowed/i.test(m) ? "El servidor de correo todavía no está configurado. Avísenle a Sabik."
        : /fetch|network/i.test(m) ? "Sin conexión a internet." : "No se pudo enviar el correo. Intenten en un rato.";
    } finally { $("lOlvide").disabled = false; }
  };
  try {
    const yo = await DB.sesion();
    if (yo) { limpiarEnlace(); await entrarApp(yo); if (S.recuperando) abrirClave(true); return; }
  } catch (e) { console.error(e); if (String(e.message) === "SIN_HOGAR") $("lError").textContent = errorLogin(e); }
  if (enlace.error) {
    $("lError").textContent = /expired|otp_expired|invalid/i.test(enlace.error)
      ? "Ese enlace ya venció o ya se usó. Escriban su correo y toquen otra vez “¿Olvidaste tu contraseña?”."
      : "El enlace del correo no funcionó. Pidan uno nuevo con “¿Olvidaste tu contraseña?”.";
    limpiarEnlace();
  }
  mostrar("pantallaLogin");
}
arrancar();
})();
