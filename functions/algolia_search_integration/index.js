const express = require('express')
const algoliasearch = require('algoliasearch').default
const catalyst = require('zcatalyst-sdk-node')

const env = require('./env')
const AppError = require('./error')
const { authenticate, handleError } = require('./middleware')
const { TABLE_NAME_PATTERN, ROWID_PATTERN, SEARCH_QUERY_PATTERN, validateFields } = require('./request')

const BULK_IMPORT_LOCK_KEY_PREFIX = 'Algolia_'
const ALGOLIA_SEGMENT_NAME = 'Algolia'
const BULK_INDEX_HANDLER_FUNCTION = 'algolia_search_bulk_index_handler'
const BULK_INDEX_JOB_POOL = 'AlgoliaBulkIndex'
const BULK_INDEX_JOB_NAME = 'algolia_bulk_index'

const algoliaClient = algoliasearch(env.algoliaAppId, env.algoliaApiKey)

/**
 * @typedef {ReturnType<typeof catalyst.initialize>} CatalystApp
 */

/**
 * @param {string} tableName
 * @param {string} query
 * @returns {Promise<import('@algolia/client-search').SearchResponse<unknown>>}
 */
const searchTable = async (tableName, query) => {
  try {
    return await algoliaClient.initIndex(tableName).search(query)
  } catch (err) {
    if (err?.name === 'ApiError' && err.status === 404) {
      throw new AppError(404, 'The given table has not been indexed in algolia yet.')
    }

    throw err
  }
}

/**
 * @param {{ catalystApp: CatalystApp, tableName: string, ROWID: string }} row
 * @returns {Promise<Record<string, unknown>>}
 */
const findAlgoliaRecord = async ({ catalystApp, tableName, ROWID }) => {
  const rows = await catalystApp.zcql().executeZCQLQuery(`SELECT * FROM ${tableName} WHERE ROWID = '${ROWID}'`)

  if (!rows.length) {
    throw new AppError(400, "No record found for the given 'ROWID'.")
  }

  const row = rows[0][tableName]

  return { ...row, objectID: row.ROWID }
}

/**
 * @param {CatalystApp} catalystApp
 * @param {string} tableName
 * @returns {Promise<void>}
 */
const ensureTableNotIndexing = async (catalystApp, tableName) => {
  const segment = await catalystApp.cache().getSegmentDetails(ALGOLIA_SEGMENT_NAME)

  if (await segment.getValue(BULK_IMPORT_LOCK_KEY_PREFIX + tableName)) {
    throw new AppError(400, 'The given table is currently being indexed in algolia.')
  }
}

const app = express()
app.use(express.json())

app.use(authenticate)

app.get('/search', async (req, res) => {
  const { query, tableName } = validateFields(req.query, {
    query: SEARCH_QUERY_PATTERN,
    tableName: TABLE_NAME_PATTERN
  })

  const searchResult = await searchTable(tableName, query)

  res.status(200).send({
    status: 'success',
    data: searchResult
  })
})

app.post('/row', async (req, res) => {
  const { ROWID, tableName } = validateFields(req.body, {
    ROWID: ROWID_PATTERN,
    tableName: TABLE_NAME_PATTERN
  })

  const algoliaRecord = await findAlgoliaRecord({ catalystApp: catalyst.initialize(req), tableName, ROWID })
  await algoliaClient.initIndex(tableName).saveObject(algoliaRecord)

  res.status(200).send({
    status: 'success',
    data: 'The given row has been successfully added to algolia.'
  })
})

app.post('/bulkIndex', async (req, res) => {
  const { tableName } = validateFields(req.body, { tableName: TABLE_NAME_PATTERN })
  const catalystApp = catalyst.initialize(req)

  await ensureTableNotIndexing(catalystApp, tableName)

  await catalystApp.jobScheduling().job().submitJob({
    job_name: BULK_INDEX_JOB_NAME,
    target_type: 'Function',
    target_name: BULK_INDEX_HANDLER_FUNCTION,
    jobpool_name: BULK_INDEX_JOB_POOL,
    params: { tableName }
  })

  res.status(200).send({
    status: 'success',
    response: 'The given table has been successfully scheduled for indexing in algolia'
  })
})

app.use((_req, res) => {
  res.status(404).send({
    status: 'failure',
    message: "We couldn't find the requested url."
  })
})

app.use(handleError)

module.exports = app
