const express = require('express');
const cors = require('cors');
const path = require('path');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');

/**
 * App de Express sin efectos secundarios (no conecta a MongoDB ni hace `listen`).
 * Se separa de `index.js` para poder levantarla en las pruebas en un puerto efímero.
 */
const app = express();

app.use(cors());
app.use(express.json());

// Servir archivos estáticos (fotos de perfil antiguas)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Rutas
app.use('/api', routes);

// Ruta de salud
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Manejo de errores
app.use(errorHandler);

module.exports = app;
