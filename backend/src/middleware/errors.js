function notFound(req, res) {
  res.status(404).json({ message: 'Ruta no encontrada.' });
}

function errorHandler(error, req, res, next) {
  console.error(error);

  if (error.code === 'SQLITE_CONSTRAINT') {
    return res.status(400).json({
      message: 'No se pudo guardar la información porque existe una restricción de datos.',
      detail: error.message
    });
  }

  res.status(error.status || 500).json({
    message: error.message || 'Error interno del servidor.'
  });
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

module.exports = {
  notFound,
  errorHandler,
  asyncHandler
};
