interface AsignaturaPlan {
  idAsignatura: number;
  nombreAsignatura: string;
  numeroCiclo: number;
  numeroOrden: number;
}

interface Par {
  absorbe: number;
  absorbida: number;
  nombreAbsorbe: string;
  nombreAbsorbida: string;
}

/**
 * Todas las asignaturas del plan con la que les corresponde en el anterior: la absorbida
 * o, si no absorben a ninguna, la misma. Es null si otra asignatura ya la absorbió.
 */
export function crearTablaAbsorcion<P extends Par>(asignaturas: AsignaturaPlan[], pares: P[]) {
  const filas = [...asignaturas]
    .sort((a, b) => a.numeroCiclo - b.numeroCiclo || a.numeroOrden - b.numeroOrden)
    .map(({ idAsignatura, nombreAsignatura }) => {
      const par = pares.find((item) => item.absorbe === idAsignatura);
      const absorbidaPorOtra = pares.some((item) => item.absorbida === idAsignatura);
      return {
        idAsignatura,
        actual: nombreAsignatura,
        anterior: par?.nombreAbsorbida ?? (absorbidaPorOtra ? null : nombreAsignatura),
        par,
      };
    });
  // Pares de asignaturas que ya se quitaron del plan: se muestran para poder eliminarlos.
  const huerfanos = pares
    .filter((par) => !asignaturas.some((item) => item.idAsignatura === par.absorbe))
    .map((par) => ({ idAsignatura: par.absorbe, actual: par.nombreAbsorbe, anterior: par.nombreAbsorbida, par }));
  return [...filas, ...huerfanos];
}
