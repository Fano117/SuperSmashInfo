import { useCallback, useState } from 'react';
import { hasAuthToken } from '@/services/api';

/**
 * Encapsula el patrón "si ya hay token ejecuta la acción; si no, pide la contraseña".
 *
 * El token vive en memoria (ver `services/api.ts`), así que tras autenticarse una vez
 * las siguientes acciones sensibles no vuelven a pedir la contraseña hasta reiniciar la app.
 *
 * Uso:
 * ```tsx
 * const auth = useAuthGate();
 * // ...
 * auth.pedirAutorizacion(() => guardarAlgo());
 * // ...
 * <PasswordModal
 *   visible={auth.visible}
 *   onCancel={auth.cancelar}
 *   onSuccess={auth.confirmar}
 *   title="🔐 AUTORIZACIÓN REQUERIDA"
 * />
 * ```
 */
export function useAuthGate() {
  const [accionPendiente, setAccionPendiente] = useState<(() => void) | null>(null);

  const pedirAutorizacion = useCallback((accion: () => void) => {
    if (hasAuthToken()) {
      accion();
      return;
    }
    // Guardar la acción dentro de un updater para que React no la ejecute al guardarla
    setAccionPendiente(() => accion);
  }, []);

  const cancelar = useCallback(() => {
    setAccionPendiente(null);
  }, []);

  const confirmar = useCallback(() => {
    const accion = accionPendiente;
    setAccionPendiente(null);
    accion?.();
  }, [accionPendiente]);

  return {
    visible: accionPendiente !== null,
    pedirAutorizacion,
    cancelar,
    confirmar,
  };
}
