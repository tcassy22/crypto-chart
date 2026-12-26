# CryptoChart

A serverless dashboard for cryptocurrency prices, price predictions and news sentiment, built on AWS.

It covers Bitcoin, Ethereum, Tether, Solana and Cardano.

> **Status:** the AWS services this project was built on are no longer running, so the website won't show data as it is. To use it, you need to deploy your own copy. See [Setting it up](#setting-it-up).

## Features

- Interactive price chart for each coin, with predicted prices alongside the historical data
- Daily, weekly and monthly views
- Sunburst chart showing positive, negative and neutral news for each coin
- Updates sent to open browsers over WebSockets when new data arrives

## How it works

```mermaid
flowchart TD
    CoinCap[CoinCap API] --> PriceScript[historicalDataDownload]
    NewsAPI[NewsAPI] --> NewsScript[newsDataDownload]
    PriceScript --> Prices[(Cryptocurrency)]
    NewsScript --> News[(NewsData)]
    Prices --> Predict[HistoricalDataPred Lambda]
    Predict <--> SageMaker[SageMaker endpoints]
    Predict --> Predictions[(PricePrediction)]
    News --> Analyse[sentimentAnalysis Lambda]
    Analyse <--> SentimentService[Sentiment web service]
    Analyse --> Sentiment[(SentimentAnalysisResults)]
    Sentiment --> Push[pushSentimentData Lambda]
    Predict --> Sockets[API Gateway WebSockets]
    Push --> Sockets
    Sockets <--> Website[Website]
```

1. Two scripts download prices and news articles and save them in DynamoDB.
2. New prices trigger a Lambda function that gets predictions from SageMaker, saves them and sends them to connected browsers.
3. New articles trigger a Lambda function that scores each description as positive, negative or neutral. Saving a score triggers another function that sends it to connected browsers.
4. When the website opens, it requests the stored data over two WebSocket connections and draws the charts with Plotly.

## Built with

- **AWS:** Lambda, DynamoDB, API Gateway WebSockets and SageMaker
- **Data download:** TypeScript and Node.js
- **Website:** HTML, CSS, JavaScript and Plotly.js
- **Data sources:** [CoinCap](https://coincap.io/) and [NewsAPI](https://newsapi.org/)

## Project structure

```
crypto-chart/
├── Typescript/
│   ├── historicalDataDownload.ts     Downloads daily prices
│   ├── newsDataDownload.ts           Downloads news articles
│   └── Javascript/                   Compiled versions of both scripts
├── Lambda function/
│   ├── Trigger Functions/            Run when DynamoDB data is added
│   │   ├── HistoricalDataPred/       Gets, saves and sends price predictions
│   │   ├── sentimentAnalysis/        Scores news articles
│   │   └── pushSentimentData/        Sends new scores to browsers
│   ├── Web Socket Functions/
│   │   ├── wsConnect/                Saves a new connection
│   │   ├── wsDisconnect/             Removes a closed connection
│   │   ├── wsDefault/                Handles unknown messages
│   │   ├── wsHistoricalPredData/     Returns prices and predictions for a coin
│   │   └── wsSentimentData/          Returns all sentiment results
│   └── Synthetic Data Functions/     Plot a synthetic dataset and its predictions
└── Website code/
    └── index.html                    The dashboard
```

## Setting it up

There is no deployment template, so the AWS resources have to be created by hand. These are the main parts, based on what the code expects. AWS charges for some of them, and SageMaker endpoints are billed for as long as they are running.

### 1. DynamoDB tables

The code expects these table names. The repository doesn't include the original table definitions, so the keys below are suggestions that fit how the code uses each table.

| Table | Partition key | Sort key | Stream trigger |
| --- | --- | --- | --- |
| `Cryptocurrency` | `currency` (String) | `timestamp` (Number) | `HistoricalDataPred` |
| `PricePrediction` | `currency` (String) | None | None |
| `NewsData` | `currency` (String) | `timestamp` (String) | `sentimentAnalysis` |
| `SentimentAnalysisResults` | `currency` (String) | `title` (String) | `pushSentimentData` |
| `WebSocketClients` | `ConnectionId` (String) | None | None |

Streams need to include new images.

### 2. Prediction and sentiment services

These are not included in the repository:

- **Predictions:** five SageMaker endpoints named `bitcoinEndpoint`, `ethereumEndpoint`, `tetherEndpoint`, `solanaEndpoint` and `cardanoEndpoint`. The requests use the format of SageMaker's DeepAR forecasting algorithm.
- **Sentiment:** a web service that accepts plain text and returns JSON with a numeric `sentiment` value. Above 0 is positive and below 0 is negative.

### 3. Lambda functions and WebSocket APIs

Create a Lambda function from each folder, with permission to use the services it calls. `sentimentAnalysis` also needs the `axios` package.

The two synthetic data functions are optional. They need the `axios` and `plotly` packages, and these environment variables: `PLOTLY_USERNAME`, `PLOTLY_KEY` and `STUDENT_ID` (the ID of the dataset to plot). Their data address and SageMaker endpoint also need replacing.

Then create two WebSocket APIs in API Gateway, each with a stage named `prod` and the `$connect`, `$disconnect` and `$default` routes. Choose the route with `$request.body.action`, and add one more route to each:

| API | Route | Lambda function |
| --- | --- | --- |
| Prices | `historicalPredData` | `wsHistoricalPredData` |
| Sentiment | `sentimentData` | `wsSentimentData` |

### 4. Replace the old addresses

| File | What to change |
| --- | --- |
| `Website code/index.html` | Both WebSocket addresses, and the background image |
| `HistoricalDataPred/index.mjs` | `domain`, for the prices API |
| `pushSentimentData/index.mjs` | `domain`, for the sentiment API |
| `sentimentAnalysis/index.mjs` | `url`, for the sentiment service |

### 5. Download the data

Both scripts need changes before they will work:

- **Prices:** the script uses CoinCap's old v2 address, which no longer exists. Update it for the [current CoinCap API](https://pro.coincap.io/api-docs).
- **News:** the search dates are fixed to February and March 2024. Change them to a period your NewsAPI plan allows.

Edit the TypeScript files and recompile them, or edit the compiled files in `Typescript/Javascript` directly.

Install the packages from the project's root folder:

```bash
npm install axios dotenv newsapi @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb
```

Create a file named `.env` in the same folder. Git ignores it.

```
CoinCap_API_KEY=your-coincap-key
NEWS_API_KEY=your-newsapi-key
```

With your AWS credentials configured for `us-east-1`, run:

```bash
node Typescript/Javascript/historicalDataDownload.js
node Typescript/Javascript/newsDataDownload.js
```

### 6. Open the website

Open `Website code/index.html` in a browser, or host it on a service such as Amazon S3.

## Limitations

- Predictions are for learning purposes only and are not financial advice.
- Prices and news are only as recent as the last time the download scripts were run.
- The dashboard layout is designed for desktop screens.
