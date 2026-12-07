export function errorHandler(err, req, res, next) {
  console.error(err)
  res.status(err.status || 500).json({ error: err.message || 'Server error', ...(err.code ? { code: err.code } : {}) })
}
