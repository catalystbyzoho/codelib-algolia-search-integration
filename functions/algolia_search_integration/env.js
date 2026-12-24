/**
 * @param {string} name
 * @returns {string}
 */
const readEnv = (name) => {
  const value = process.env[name]

  if (!value) {
    throw new Error(`Environment variable '${name}' is not set.`)
  }

  return value
}

module.exports = {
  algoliaAppId: readEnv('ALGOLIA_APP_ID'),
  algoliaApiKey: readEnv('ALGOLIA_API_KEY'),
  codelibSecretKey: readEnv('CODELIB_SECRET_KEY')
}
