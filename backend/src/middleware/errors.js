function notFound(req, res) {
  res.status(404).json({ message: 'Ruta no encontrada.' });
}

function errorHandler(error, req, res, next) {
  console.error(error);

  if (error.code === 'SQLITE_CONSTRAINT') {
    const detail = error.message || '';
    let message = 'No se pudo guardar la información porque no cumple una restricción de datos.';

    if (detail.includes('users.email')) {
      message = 'No se puede guardar el usuario, porque ya hay uno con ese correo registrado.';
    } else if (detail.includes('users.username')) {
      message = 'No se puede guardar el usuario, porque ya hay uno con ese nombre de usuario registrado.';
    } else if (detail.includes('roles.name')) {
      message = 'No se puede guardar el rol, porque ya existe uno con ese nombre.';
    } else if (detail.includes('stages.stage_order')) {
      message = 'No se puede guardar la etapa, porque ya existe una etapa con ese orden.';
    } else if (detail.includes('requirements')) {
      message = 'No se puede guardar el requisito. Revisa que los datos estén completos y sean válidos.';
    }

    return res.status(400).json({
      message,
      detail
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
