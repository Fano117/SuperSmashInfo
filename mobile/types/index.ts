// Tipos para SuperSmashInfo

export type AvatarId =
  | 'mario' | 'luigi' | 'peach' | 'yoshi' | 'toad' | 'bowser'
  | 'link' | 'zelda' | 'samus' | 'kirby' | 'pikachu' | 'fox'
  | 'falcon' | 'ness' | 'banjo' | 'gamewatch' | 'dk' | 'diddy';

export interface Usuario {
  _id: string;
  nombre: string;
  dojos: number;
  pendejos: number;
  mimidos: number;
  castitontos: number;
  chescos: number;
  deuda: number;
  avatar?: AvatarId;
  fotoUrl?: string | null;
  /** Borrado lógico: las listas solo devuelven activos. */
  activo?: boolean;
  total?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Banco {
  _id: string;
  total: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ModificacionRegistro {
  fecha: string;
  valoresAnteriores: {
    dojos: number;
    pendejos: number;
    mimidos: number;
    castitontos: number;
    chescos: number;
  };
  valoresNuevos: {
    dojos: number;
    pendejos: number;
    mimidos: number;
    castitontos: number;
    chescos: number;
  };
}

export interface RegistroSemanal {
  _id: string;
  usuario: Usuario | string;
  semana: string;
  /** `conteo` = captura normal; `apuesta` = movimiento generado al resolver una apuesta. */
  origen?: 'conteo' | 'apuesta';
  apuesta?: string | null;
  detalle?: string;
  rol?: 'ganador' | 'perdedor';
  dojos: number;
  pendejos: number;
  mimidos: number;
  castitontos: number;
  chescos: number;
  historialModificaciones?: ModificacionRegistro[];
  createdAt?: string;
  updatedAt?: string;
}

export interface HistorialSemana {
  semana: string;
  registros: RegistroSemanal[];
}

export interface Transaccion {
  _id: string;
  usuario: Usuario | string;
  monto: number;
  tipo: 'pago' | 'pago_deuda' | 'retiro';
  descripcion?: string;
  /** Solo en gastos: true = "Préstamo Smash" (genera deuda). Ausente en datos antiguos ⇒ préstamo. */
  prestamo?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type TipoPunto = 'dojos' | 'pendejos' | 'chescos' | 'mimidos' | 'castitontos';

/** Resultado de un jugador en una apuesta: con dojos gana el elegido; con el resto, el elegido pierde. */
export type RolApuesta = 'ganador' | 'perdedor';

export interface CambioApuesta {
  usuario: Usuario | string;
  delta: number;
  rol?: RolApuesta;
}

export interface Apuesta {
  _id: string;
  participantes: (Usuario | string)[];
  tipoPunto: TipoPunto;
  cantidad: number;
  semana?: string;
  ganador?: Usuario | string;
  estado: 'pendiente' | 'resuelta' | 'cancelada';
  cambios?: CambioApuesta[];
  resueltaEn?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ConteoSemanalInput {
  usuarioId: string;
  semana?: string;
  dojos?: number;
  pendejos?: number;
  mimidos?: number;
  castitontos?: number;
  chescos?: number;
}

export interface PuntosDelta {
  dojos?: number;
  pendejos?: number;
  mimidos?: number;
  castitontos?: number;
  chescos?: number;
}

export interface ResumenUsuario {
  usuario: string;
  totales: {
    dojos: number;
    pendejos: number;
    mimidos: number;
    castitontos: number;
    chescos: number;
    total: number;
  };
  ultimasDosSemanas: {
    dojos: number;
    pendejos: number;
    mimidos: number;
    castitontos: number;
    chescos: number;
  };
}

export interface RuletaConfig {
  modo: 'numeros' | 'integrantes';
  campos: number;
  valores?: string[];
}
