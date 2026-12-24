class AppError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message
   */
  constructor (statusCode, message) {
    super(message)

    this.statusCode = statusCode
  }
}

module.exports = AppError
