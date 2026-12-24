const env = require('./env')
const AppError = require('./error')

const CODELIB_SECRET_KEY_HEADER = 'catalyst-codelib-secret-key'
const PLACEHOLDER_SECRET_KEY = 'CODELIB_FAKE_KEY'

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 * @returns {void}
 */
const authenticate = (req, _res, next) => {
  const secretKey = req.get(CODELIB_SECRET_KEY_HEADER)

  if (!secretKey || secretKey === PLACEHOLDER_SECRET_KEY || secretKey !== env.codelibSecretKey) {
    next(new AppError(401, "You don't have permission to perform this operation. Kindly contact your administrator for more details."))
    return
  }

  next()
}

/**
 * Errors raised by Express itself, such as a malformed JSON body, carry their HTTP status.
 * @param {unknown} err
 * @returns {err is Error & { status: number }}
 */
const isRequestError = (err) =>
  err instanceof Error && 'expose' in err && err.expose === true && 'status' in err && typeof err.status === 'number'

/**
 * Express treats a middleware as the error handler only when it declares all four parameters.
 * @param {unknown} err
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} _next
 * @returns {void}
 */
const handleError = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).send({ status: 'failure', message: err.message })
    return
  }

  if (isRequestError(err)) {
    res.status(err.status).send({ status: 'failure', message: err.message })
    return
  }

  console.log('Error :::', err instanceof Error ? err.message : err)
  res.status(500).send({
    status: 'failure',
    message: "We're unable to process your request. Kindly check logs to know more details."
  })
}

module.exports = { authenticate, handleError }
