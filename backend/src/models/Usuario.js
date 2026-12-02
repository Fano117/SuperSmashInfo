const mongoose = require('mongoose');

// Catálogo de avatares 8-bit; debe coincidir con `AvatarId` en mobile/types/index.ts.
const AVATARES = [
  'mario', 'luigi', 'peach', 'yoshi', 'toad', 'bowser',
  'link', 'zelda', 'samus', 'kirby', 'pikachu', 'fox',
  'falcon', 'ness', 'banjo', 'gamewatch', 'dk', 'diddy'
];

const usuarioSchema = new mongoose.Schema({
  nombre: {
    type: String,
    required: [true, 'El nombre es requerido'],
    unique: true,
    trim: true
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
  deuda: {
    type: Number,
    default: 0
  },
  avatar: {
    type: String,
    enum: {
      values: AVATARES,
      message: 'Avatar inválido'
    },
    default: 'mario'
  },
  fotoUrl: {
    type: String,
    default: null
  },
  // La foto se guarda en MongoDB para sobrevivir a los redespliegues de Render
  // (el disco del contenedor es efímero). `select: false` evita enviarla en los listados.
  fotoData: {
    type: Buffer,
    select: false
  },
  fotoMime: {
    type: String,
    select: false
  },
  // Borrado lógico: el jugador desaparece de las listas pero conserva su historial
  // (registros semanales, apuestas resueltas y highscores siguen apuntando a él).
  activo: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Virtual para calcular el total de puntos
// Dojos suman, pendejos/mimidos/castitontos restan, chescos son neutrales
usuarioSchema.virtual('total').get(function() {
  return this.dojos - this.pendejos - this.mimidos - this.castitontos;
  // chescos no afectan el total
});

usuarioSchema.set('toJSON', { virtuals: true });
usuarioSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Usuario', usuarioSchema);
