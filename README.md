# Algolia Search Integration

**Give your Catalyst app fast, typo-tolerant search over its Data Store tables - with no search server to run.**

## What it does

```mermaid
flowchart LR
    app(["Your app"]) -- "saves data" --> store[("Catalyst<br/>Data Store")]
    store -- "1. Copies everything once" --> algolia[("Algolia<br/>search index")]
    store -- "2. Sends every change after that" --> algolia
    search(["Search box<br/>in your app"]) -- "3. Searches" --> algolia
```

1. **Copy everything once.** With one request, every row of a Data Store table is copied into an Algolia index of the same name. The copy runs in the background.
2. **Keep it current.** From then on, every row your app adds, changes or deletes is sent to Algolia within moments, so search results never go stale.
3. **Search.** Your app sends what the user typed and gets ranked results back from Algolia in milliseconds.

## Why use it

- **Search your users will like** - Algolia ranks results by relevance and forgives typos.
- **Nothing to host** - Algolia runs the search; your app just asks.
- **Always current** - changes reach the index on their own.
- **Safe to repeat** - copying a table again updates what is already in the index instead of creating duplicates.

## Before you start

You need:

- A **Catalyst project** with the data you want to search in the Data Store.
- An **Algolia** account.
- This **CodeLib installed** in your project. You can find the installation guide in your Catalyst console: open the **Catalyst CodeLibs** section at the bottom of the console and click the **Algolia Search Integration** tile.

## Set it up

### Step 1 - Get your Algolia keys

From your Algolia dashboard, note your [Application ID](https://support.algolia.com/hc/en-us/articles/11040113398673-Where-can-I-find-my-application-ID-and-the-index-name-) and your [Admin API key](https://www.algolia.com/account/api-keys).

### Step 2 - Fill in the settings

In your project folder, fill in these [environment variables](https://docs.catalyst.zoho.com/en/serverless/help/functions/implementation/#environmental-variables) under `env_variables` in `functions/<function>/catalyst-config.json` of the functions listed below, then deploy the functions again with `catalyst deploy --only functions`. If one is missing, the function stops and names it in the logs.

| Setting | What to enter | Functions |
| --- | --- | --- |
| `ALGOLIA_APP_ID` | Your Algolia Application ID | All three |
| `ALGOLIA_API_KEY` | Your Algolia Admin API key | All three |
| `CODELIB_SECRET_KEY` | A password of your choice, needed to call the CodeLib | `algolia_search_integration` only |

### Step 3 - Turn on automatic updates

In the Catalyst console, open **Signals** (click **Start Exploring** the first time) and:

1. Add a Catalyst publisher for the **Data Store**, with **Event Ordering** enabled.
2. Create a rule with the **row_inserted**, **row_updated** and **row_deleted** events of the tables you want to search.
3. Choose the **algolia_search_record_handler** function as the target.

### Step 4 - Copy your tables

Copy each table once, as shown below. Automatic updates keep it current from then on.

## Use it

All requests go to `https://<your-project-domain>/server/algolia_search_integration` and need your `CODELIB_SECRET_KEY` in the `catalyst-codelib-secret-key` header.

### Copy a whole table

```bash
curl -X POST "https://<your-project-domain>/server/algolia_search_integration/bulkIndex" \
  -H "catalyst-codelib-secret-key: <your secret key>" \
  -H "Content-Type: application/json" \
  -d '{ "tableName": "Products" }'
```

| Field | What to send |
| --- | --- |
| `tableName` | The Data Store table name: letters, digits and underscores |

Returns `200` once the copy has started. The copy runs in the background. Follow it in the Catalyst [application logs](https://docs.catalyst.zoho.com/en/devops/help/logs/application-logs/).

### Search

```bash
curl "https://<your-project-domain>/server/algolia_search_integration/search?tableName=Products&query=blue%20shoes" \
  -H "catalyst-codelib-secret-key: <your secret key>"
```

| Field (in the URL) | What to send |
| --- | --- |
| `tableName` | The Data Store table name |
| `query` | What the user typed; it cannot be empty |

Returns `200` with Algolia's search result in `data`, the matching rows under `hits`.

### Fix a single row

If one row is missing or out of date in the search results, send it again:

```bash
curl -X POST "https://<your-project-domain>/server/algolia_search_integration/row" \
  -H "catalyst-codelib-secret-key: <your secret key>" \
  -H "Content-Type: application/json" \
  -d '{ "tableName": "Products", "ROWID": "3215000000123456" }'
```

| Field | What to send |
| --- | --- |
| `tableName` | The Data Store table name |
| `ROWID` | The row's ROWID in quotes, for example `"3215000000123456"`. Sent without quotes, large IDs can change and point to the wrong row |

Returns `200` when the row is indexed again.

### What you get back

| Status | When |
| --- | --- |
| `200` | Done (`/search`, `/row`) or started (`/bulkIndex`) |
| `400` | A field is missing or invalid, the row is not in the Data Store, or the table is already being copied |
| `401` | The secret key header is missing or wrong |
| `404` | The table has not been copied to Algolia yet (`/search`), or the URL does not exist |
| `500` | Anything else; the details are in the application logs |

## Note

- **Index names match table names.** Each Data Store table goes to the Algolia index with exactly the same name. Algolia creates the index on the first copy.
- **Search runs on Algolia's copy** of your data, not on the Data Store itself. That is why the automatic updates matter.
- **One copy of a table at a time.** A second copy of the same table is refused until the first one finishes.
- **Copying several tables at once:** the CodeLib's job pool **AlgoliaBulkIndex** has 256 MB, so it copies one table at a time and queues the rest. Give it more memory in **Job Scheduling** to copy several tables at once.
- **Very large tables:** a copy runs as a single job, and Catalyst stops jobs after 15 minutes, so a very large table may not be fully copied in one go. Check the logs after the first copy of a big table.
- **Sensitive data:** the Catalyst resources of this CodeLib are not subject to HIPAA compliance. If you work with ePHI or other sensitive user data, use [Catalyst's HIPAA compliance](https://docs.catalyst.zoho.com/en/getting-started/hipaa-compliance/) support.

---

## Under the hood

### What the CodeLib installs

| Resource | Created by | Purpose |
| --- | --- | --- |
| [Advanced I/O function](https://docs.catalyst.zoho.com/en/serverless/help/functions/advanced-io/) `algolia_search_integration` | CodeLib install | `/search`, `/row` and `/bulkIndex` |
| [Job function](https://docs.catalyst.zoho.com/en/serverless/help/functions/job-functions/) `algolia_search_bulk_index_handler` | CodeLib install | Copies a table into Algolia |
| [Event function](https://docs.catalyst.zoho.com/en/serverless/help/functions/event-functions/) `algolia_search_record_handler` | CodeLib install | Applies each Signals delivery of row changes to Algolia |
| [Job Scheduling](https://docs.catalyst.zoho.com/en/job-scheduling/help/jobpool/introduction/) job pool `AlgoliaBulkIndex` | CodeLib install | Runs the copy jobs, one at a time at 256 MB |
| [Cache](https://docs.catalyst.zoho.com/en/cloud-scale/help/cache/introduction/) segment `Algolia` | CodeLib install | Marks the tables being copied, so a table is never copied twice at once |
| [Signals](https://docs.catalyst.zoho.com/en/signals/) rule | You (step 3) | Sends Data Store row events to the event function |

### How a copy runs

1. `/bulkIndex` checks that the table is not already being copied and submits a job to the **AlgoliaBulkIndex** pool.
2. The job marks the table as being copied (cache key `Algolia_<tableName>`, expires after 1 hour), reads the table 300 rows at a time in ROWID order and saves the rows to Algolia with the ROWID as the `objectID`, so existing records are updated instead of duplicated.
3. When the table is done, the job removes the mark.

### How automatic updates run

Signals sends row changes in batches. For each batch, the event function makes one Algolia batch call: rows that were inserted or updated are saved, and rows that were deleted are removed.
