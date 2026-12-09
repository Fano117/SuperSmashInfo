const mongoose = require('mongoose');

const resultadoSchema = new mongoose.Schema({
  cosa: {
    type: String,
    required: true
  },
  jugador: {
    type: String,
    required: true
  }
});

const dojoRifaSchema = new mongoose.Schema({
  nombre: {
    type: String,
    default: 'Rifa del Dojo'
  },
  resultados: [resultadoSchema],
  totalCosas: {
    type: Number,
    default: 0
  },
  // Identificador generado por la app para que un doble envío no cree dos rifas (idempotencia).
  clave: {
    type: String,
    default: undefined
  },
  fechaCreacion: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

dojoRifaSchema.index(
  { clave: 1 },
  { unique: true, partialFilterExpression: { clave: { $type: 'string' } } }
);

module.exports = mongoose.model('DojoRifa', dojoRifaSchema);
