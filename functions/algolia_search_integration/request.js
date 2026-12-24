const AppError = require('./error')

const TABLE_NAME_PATTERN = /^[A-Za-z0-9_]+$/
const ROWID_PATTERN = /^[0-9]+$/
const SEARCH_QUERY_PATTERN = /\S/

/**
 * @param {Record<string, unknown> | undefined} source
 * @param {Record<string, RegExp>} fieldPatterns
 * @returns {Record<string, string>}
 */
const validateFields = (source, fieldPatterns) => {
  /** @type {Record<string, string>} */
  const fields = {}

  for (const [fieldName, pattern] of Object.entries(fieldPatterns)) {
    const value = source?.[fieldName]

    if (value === undefined || value === null || value === '') {
      throw new AppError(400, `'${fieldName}' cannot be empty.`)
    }

    if (typeof value !== 'string') {
      throw new AppError(400, `'${fieldName}' must be a string.`)
    }

    if (!pattern.test(value)) {
      throw new AppError(400, `'${fieldName}' is invalid.`)
    }

    fields[fieldName] = value
  }

  return fields
}

module.exports = { TABLE_NAME_PATTERN, ROWID_PATTERN, SEARCH_QUERY_PATTERN, validateFields }
