export function errorHandler(error, _req, res, _next) {
  if (error.code === 'P2002') {
    return res.status(409).json({
      error: {
        code: 'UNIQUE_CONSTRAINT',
        message: 'A record with the same value already exists',
        field: error.meta?.target,
      },
    })
  }

  if (error.code === 'P2003') {
    return res.status(400).json({
      error: {
        code: 'INVALID_REFERENCE',
        message: 'A referenced record does not exist',
        field: error.meta?.field_name,
      },
    })
  }

  const status = error.status || 500
  const code = error.code && !error.code.startsWith('P') ? error.code : 'INTERNAL_ERROR'
  if (status === 500) console.error(error)
  const message = status === 500 ? 'An unexpected server error occurred' : error.message

  res.status(status).json({ error: { code, message } })
}
