/* =====================================================================
   CONFIGURACIÓN — lo único que hay que cambiar para conectar la base de datos.
   Supabase → Project Settings → API:
     - "Project URL"            → SUPABASE_URL
     - "anon public" (API key)  → SUPABASE_ANON_KEY
   La anon key es pública por diseño: la seguridad la dan el login y las reglas RLS.
   Si se dejan vacías, la app abre en MODO DEMOSTRACIÓN (datos solo en este navegador).
   ===================================================================== */
window.CONFIG = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
  NOMBRE_APP: "Cuentas de la casa",
};
