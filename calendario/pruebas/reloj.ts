// Reloj corrido para las suites que dependen de «hoy» (pruebas/google/rezagadas.test.ts).
//
// Corre Date.now() y new Date() (sin argumentos) de TODO el proceso para que «ahora» sea `iso`, sin
// detenerlo: el tiempo sigue avanzando, así que los plazos, las latencias y los tokens funcionan igual.
// El motor, el simulador de Google y los Blobs en memoria corren en el mismo proceso, así que todos ven
// la misma hora. Llámalo antes de arrancar el simulador.
//
// Por qué: una suite con fechas fijas (una serie desde el 12-nov-2026) cambia de comportamiento cuando esas
// fechas pasan, porque el motor pone primero los días de hoy en adelante (prioridad() en
// servidor/google/transporte.ts). Eso es a propósito en el motor; la prueba es la que tiene que fijar su «hoy».

const Real = Date;
let desfase = 0;

class DateCorrida extends Real {
  constructor(...a: unknown[]) {
    if (a.length === 0) super(Real.now() + desfase);
    else super(...(a as [string | number | Date]));
  }
  static now() {
    return Real.now() + desfase;
  }
}

/** Desde ya, «ahora» es `iso` (y sigue corriendo). */
export function correrRelojA(iso: string) {
  const objetivo = Real.parse(iso);
  if (!Number.isFinite(objetivo)) throw new Error(`Fecha no válida: ${iso}`);
  desfase = objetivo - Real.now();
  globalThis.Date = DateCorrida as DateConstructor;
}
