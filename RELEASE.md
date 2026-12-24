Catalyst Event Listeners have been replaced with Job Scheduling and Signals

Changes:

1. algolia_search_bulk_index_handler is now a Job function, submitted by /bulkIndex to the job pool AlgoliaBulkIndex, which the CodeLib creates (type Function, 256 MB, so only one bulk index job runs at a time). It validates its params, holds the table's indexing lock (1 hour expiry) while it runs and releases it when done.
2. algolia_search_record_handler now receives Data Store events from a Signals rule and syncs each delivery with a single Algolia batch call.
3. /search, /row and /bulkIndex now reject, with 400, a tableName that is not alphanumeric/underscore and a ROWID that is not a string of digits.
4. Missing ALGOLIA_APP_ID, ALGOLIA_API_KEY or CODELIB_SECRET_KEY now fails the function at startup.
5. Updated all functions to the node24 stack, zcatalyst-sdk-node to 3.4.0 and express to 5.3.0.
