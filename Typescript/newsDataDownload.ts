const NewsAPI = require('newsapi');
const dotenv = require('dotenv');
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { PutCommand, DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// Initialize DynamoDB client
const client = new DynamoDBClient({ region: "us-east-1" });
const documentClient = DynamoDBDocumentClient.from(client);

// Load environment variables
dotenv.config();

// Initialize NewsAPI client
const newsapi = new NewsAPI(process.env.NEWS_API_KEY);

// Array of cryptocurrencies to fetch news for
const currencies: string[] = ["bitcoin", "ethereum", "tether", "solana", "cardano"];

// Function to fetch news data for a specific cryptocurrency
const fetchNewsData = async (coin: string): Promise<void> => {
    try {
        // Fetch news articles using NewsAPI
        const response = await newsapi.v2.everything({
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
                const command = new PutCommand({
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
                    const response = await documentClient.send(command);
                    console.log(response);
                } catch (err) {
                    const errorObj = err as Error;
                    console.error("ERROR uploading data:", errorObj.message);
                    console.error("Error details:", JSON.stringify(err));
                }
            }
        }
    } catch (error) {
        console.error(error);
    }
};

// Function to fetch news data for all cryptocurrencies
const fetchAllNews = async (): Promise<void> => {
    for (const currency of currencies) {
        await fetchNewsData(currency);
    }
};

// Fetch news data for all cryptocurrencies
fetchAllNews();
