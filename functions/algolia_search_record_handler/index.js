const algoliasearch = require('algoliasearch').default

const env = require('./env')

const ROW_DELETED_EVENT = 'row_deleted'

const algoliaClient = algoliasearch(env.algoliaAppId, env.algoliaApiKey)

/**
 * @typedef {import('./types/signals').DataStoreEvent} DataStoreEvent
 * @typedef {import('@algolia/client-search').MultipleBatchRequest} AlgoliaBatchOperation
 */

/**
 * @param {DataStoreEvent} event
 * @returns {boolean}
 */
const isDataStoreRowEvent = (event) => Boolean(event.data?.table_details?.table_name)

/**
 * @param {DataStoreEvent} event
 * @returns {AlgoliaBatchOperation}
 */
const toAlgoliaOperation = ({ data, event_config: eventConfig }) => {
  const { table_details: tableDetails, ...record } = data

  if (eventConfig.api_name === ROW_DELETED_EVENT) {
    return { indexName: tableDetails.table_name, action: 'deleteObject', body: { objectID: record.ROWID } }
  }

  return { indexName: tableDetails.table_name, action: 'updateObject', body: { ...record, objectID: record.ROWID } }
}

/**
 * @param {import('./types/event').EventDetails} event
 * @param {import('./types/event').Context} context
 * @returns {Promise<void>}
 */
module.exports = async (event, context) => {
  try {
    const { events } = /** @type {import('./types/signals').SignalsDelivery} */ (event.getRawData())
    const rowEvents = events.filter(isDataStoreRowEvent)

    if (rowEvents.length < events.length) {
      console.log('Skipped events that are not Data Store row events ::: ', events.length - rowEvents.length)
    }

    if (rowEvents.length) {
      await algoliaClient.multipleBatch(rowEvents.map(toAlgoliaOperation))
    }

    console.log('Records has been synced in Algolia successfully. Total records synced ::: ', rowEvents.length)
    context.closeWithSuccess()
  } catch (err) {
    console.log('Error :::', err?.message || err)
    context.closeWithFailure()
  }
}
