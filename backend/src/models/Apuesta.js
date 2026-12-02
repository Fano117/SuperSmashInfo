const mongoose = require('mongoose');

// Movimiento aplicado a un participante al resolver (auditoría)
const cambioSchema = new mongoose.Schema({
  usuario: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true
  },
  delta: {
    type: Number,
    required: true
  }
}, { _id: false });

const apuestaSchema = new mongoose.Schema({
  participantes: {
    type: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Usuario'
    }],
    validate: {
      validator: (participantes) => Array.isArray(participantes) && participantes.length >= 2,
      message: 'La apuesta necesita al menos 2 participantes'
    }
  },
  tipoPunto: {
    type: String,
    enum: ['dojos', 'pendejos', 'chescos', 'mimidos', 'castitontos'],
    required: true
  },
  cantidad: {
    type: Number,
    required: true,
    min: [0.01, 'La cantidad debe ser mayor que 0'],
    validate: {
      validator: (cantidad) => Number.isFinite(cantidad),
      message: 'La cantidad no es un número válido'
    }
  },
  // Semana en la que se abrió la apuesta (AAAA-Snn), para reflejarla en el historial
  semana: {
    type: String,
    default: ''
  },
  ganador: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario'
  },
  estado: {
    type: String,
    enum: ['pendiente', 'resuelta', 'cancelada'],
    default: 'pendiente'
  },
  // Se completa al resolver: un movimiento por participante (ganador +, perdedores −)
  cambios: {
    type: [cambioSchema],
    default: []
  },
  resueltaEn: Date
}, {
  timestamps: true
});

module.exports = mongoose.model('Apuesta', apuestaSchema);
