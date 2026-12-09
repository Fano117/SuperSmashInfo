const mongoose = require('mongoose');

// Sub-esquema para historial de modificaciones
const modificacionSchema = new mongoose.Schema({
  fecha: {
    type: Date,
    default: Date.now
  },
  valoresAnteriores: {
    dojos: Number,
    pendejos: Number,
    mimidos: Number,
    castitontos: Number,
    chescos: Number
  },
  valoresNuevos: {
    dojos: Number,
    pendejos: Number,
    mimidos: Number,
    castitontos: Number,
    chescos: Number
  }
}, { _id: false });

const registroSemanalSchema = new mongoose.Schema({
  usuario: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true
  },
  semana: {
    type: String,
    required: true
  },
  // Distingue el conteo normal de los movimientos generados por apuestas
  origen: {
    type: String,
    enum: ['conteo', 'apuesta'],
    default: 'conteo'
  },
  // Apuesta que generó este registro (solo cuando origen === 'apuesta')
  apuesta: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Apuesta',
    default: null
  },
  // Texto legible para el historial (p. ej. "Ganó apuesta de 0.5 dojos")
  detalle: {
    type: String,
    default: ''
  },
  // Resultado del jugador en la apuesta (solo cuando origen === 'apuesta')
  rol: {
    type: String,
    enum: ['ganador', 'perdedor'],
    default: undefined
  },
  dojos: {
    type: Number,
    default: 0
  },
  pendejos: {
    type: Number,
    default: 0
  },
  mimidos: {
    type: Number,
    default: 0
  },
  castitontos: {
    type: Number,
    default: 0
  },
  chescos: {
    type: Number,
    default: 0
  },
  historialModificaciones: {
    type: [modificacionSchema],
    default: []
  }
}, {
  timestamps: true
});

// RN-02 a nivel de base de datos: un solo conteo con dojos > 0 por (usuario, semana).
// Cierra la carrera "comprobar y luego insertar" entre peticiones concurrentes (T-CON-03/06).
// Los registros antiguos sin `origen` quedan fuera del índice; la ruta los sigue revisando.
registroSemanalSchema.index(
  { usuario: 1, semana: 1 },
  {
    name: 'conteo_dojos_unico_por_semana',
    unique: true,
    partialFilterExpression: { origen: 'conteo', dojos: { $gt: 0 } }
  }
);
registroSemanalSchema.index({ apuesta: 1 }, { sparse: true });

module.exports = mongoose.model('RegistroSemanal', registroSemanalSchema);
