export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      const issue = result.error.issues[0]
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: issue.message,
          field: issue.path.join('.'),
        },
      })
    }
    req.validatedBody = result.data
    next()
  }
}
