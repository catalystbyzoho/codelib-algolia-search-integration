const algoliasearch = require('algoliasearch').default
const catalyst = require('zcatalyst-sdk-node')

const env = require('./env')

const MAX_RECORDS = 300
const BULK_IMPORT_LOCK_KEY_PREFIX = 'Algolia_'
const ALGOLIA_SEGMENT_NAME = 'Algolia'
const LOCK_EXPIRY_HOURS = 1

const algoliaClient = algoliasearch(env.algoliaAppId, env.algoliaApiKey)

/**
 * @typedef {ReturnType<typeof catalyst.initialize>} CatalystApp
 * @typedef {import('zcatalyst-sdk-node/lib/cache/segment').Segment} Segment
 */

/**
 * Validates the job params and checks that the table is not already being indexed.
 * @param {{ segment: Segment, lockKey: string, tableName: string | undefined }} bulkIndex
 * @returns {Promise<void>}
 */
const preCheck = async ({ segment, lockKey, tableName }) => {
  if (!/^[A-Za-z0-9_]+$/.test(tableName ?? '')) {
    throw new Error(`Invalid 'tableName' job param ::: ${tableName}`)
  }

  if (await segment.getValue(lockKey)) {
    throw new Error(`The table '${tableName}' is currently being indexed in algolia.`)
  }
}

/**
 * Pages by ROWID instead of by offset, so rows deleted during the run cannot shift other rows out of a page.
 * @param {{ catalystApp: CatalystApp, tableName: string }} bulkIndex
 * @returns {Promise<void>}
 */
const indexTable = async ({ catalystApp, tableName }) => {
  const zcql = catalystApp.zcql()
  const index = algoliaClient.initIndex(tableName)
  let lastRowId = ''
  let indexedRecords = 0
  let pageSize = 0

  do {
    const whereCondition = lastRowId ? `WHERE ROWID > ${lastRowId} ` : ''
    const rows = await zcql.executeZCQLQuery(`SELECT * FROM ${tableName} ${whereCondition}ORDER BY ROWID LIMIT ${MAX_RECORDS}`)
    const algoliaRecords = rows.map((row) => ({ ...row[tableName], objectID: row[tableName].ROWID }))

    if (algoliaRecords.length) {
      await index.saveObjects(algoliaRecords)
      lastRowId = String(algoliaRecords[algoliaRecords.length - 1].objectID)
    }

    indexedRecords += algoliaRecords.length
    pageSize = algoliaRecords.length
  } while (pageSize === MAX_RECORDS)

  console.log('Records has been inserted in Algolia. Total records inserted ::: ', indexedRecords)
}

/**
 * @param {import('./types/job').JobRequest} jobRequest
 * @param {import('./types/job').Context} context
 * @returns {Promise<void>}
 */
module.exports = async (jobRequest, context) => {
  try {
    const { tableName } = jobRequest.getAllJobParams()
    const lockKey = BULK_IMPORT_LOCK_KEY_PREFIX + tableName

    const catalystApp = catalyst.initialize(context, { scope: 'admin' })
    const segment = await catalystApp.cache().getSegmentDetails(ALGOLIA_SEGMENT_NAME)

    await preCheck({ segment, lockKey, tableName })
    await segment.put(lockKey, tableName, LOCK_EXPIRY_HOURS)

    try {
      await indexTable({ catalystApp, tableName })
    } finally {
      await segment.delete(lockKey)
    }

    context.closeWithSuccess()
  } catch (err) {
    console.log('Error :::', err?.message || err)
    context.closeWithFailure()
  }
}
