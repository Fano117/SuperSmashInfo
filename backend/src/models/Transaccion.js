const mongoose = require('mongoose');

const transaccionSchema = new mongoose.Schema({
  usuario: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: false
  },
  monto: {
    type: Number,
    required: true
  },
  tipo: {
    type: String,
    enum: ['pago', 'pago_deuda', 'retiro'],
    required: true
  },
  descripcion: {
    type: String,
    default: ''
  },
  // Solo en gastos (`retiro`): true = "Préstamo Smash" (el monto se suma a la deuda del jugador);
  // false = gasto del grupo que no se devuelve. Ausente en datos antiguos ⇒ se trata como préstamo.
  prestamo: {
    type: Boolean,
    default: undefined
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Transaccion', transaccionSchema);
