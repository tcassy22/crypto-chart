"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
const NewsAPI = require('newsapi');
const dotenv = require('dotenv');
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
// Initialize DynamoDB client
const client = new client_dynamodb_1.DynamoDBClient({ region: "us-east-1" });
const documentClient = lib_dynamodb_1.DynamoDBDocumentClient.from(client);
// Load environment variables
dotenv.config();
// Initialize NewsAPI client
const newsapi = new NewsAPI(process.env.NEWS_API_KEY);
// Array of cryptocurrencies to fetch news for
const currencies = ["bitcoin", "ethereum", "tether", "solana", "cardano"];
// Function to fetch news data for a specific cryptocurrency
const fetchNewsData = (coin) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        // Fetch news articles using NewsAPI
        const response = yield newsapi.v2.everything({
            q: coin,
            from: '2024-02-28',
            to: '2024-03-28',
            language: 'en',
            sortBy: 'relevancy'
        });
        // Process each article in the response
        for (const article of response.articles) {
            // Check if the article description is valid
            if (article.description !== null && article.description !== "[Removed]") {
                // Extract article publication date
                const date = new Date(article.publishedAt);
                // Create DynamoDB PutCommand to store the article data
                const command = new lib_dynamodb_1.PutCommand({
                    TableName: "NewsData",
                    Item: {
                        "currency": coin,
                        "title": article.title,
                        "description": article.description,
                        "timestamp": date.getTime().toString(),
                    }
                });
                try {
                    // Send the PutCommand to DynamoDB to store the article
                    const response = yield documentClient.send(command);
                    console.log(response);
                }
                catch (err) {
                    const errorObj = err;
                    console.error("ERROR uploading data:", errorObj.message);
                    console.error("Error details:", JSON.stringify(err));
                }
            }
        }
    }
    catch (error) {
        console.error(error);
    }
});
// Function to fetch news data for all cryptocurrencies
const fetchAllNews = () => __awaiter(void 0, void 0, void 0, function* () {
    for (const currency of currencies) {
        yield fetchNewsData(currency);
    }
});
// Fetch news data for all cryptocurrencies
fetchAllNews();
//# sourceMappingURL=newsDataDownload.js.map