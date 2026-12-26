// Import Axios for HTTP requests and DynamoDB client
import axios from 'axios';
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { PutCommand, DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// Initialize DynamoDB client
const client = new DynamoDBClient({ region: "us-east-1" });
const documentClient = DynamoDBDocumentClient.from(client);

// Function to get sentiment analysis result
async function getSentiment(text) {
    const url = `https://kmqvzxr68e.execute-api.us-east-1.amazonaws.com/prod`;

    try {
        const response = await axios.post(url, text, {
            headers: {
                'Content-Type': 'text/plain'
            }
        });

        // Determine sentiment based on response data
        let sentimentResult = "neutral";
        if (response.data.sentiment > 0) {
            sentimentResult = "pos";
        } else if (response.data.sentiment < 0) {
            sentimentResult = "neg";
        }
            
        return sentimentResult;
    } catch (error) {
        console.error('Error:', error.message);
        throw error;
    }
}

// Function to save sentiment analysis result to DynamoDB
async function saveSentimentResult(currency, title, sentiment) {
    const command = new PutCommand({
        TableName: 'SentimentAnalysisResults',
        Item: {
            "title": title,
            "currency" : currency,
            "sentiment": sentiment
        }
    });

    try {
        // Send command to DynamoDB
        const response = await documentClient.send(command);
        console.log(response);
        console.log('Sentiment result saved:', { currency, title, sentiment });
    } catch (err) {
        console.error("ERROR uploading data:", err);
        throw err;
    }
}

// Lambda function handler
export async function handler(event, context) {
    try {
        // Process each record in the event
        const promises = event.Records.map(async (record) => {
            if (record.eventName === "INSERT") {
                const currency = record.dynamodb.NewImage.currency.S;
                const title = record.dynamodb.NewImage.title.S;
                const text = record.dynamodb.NewImage.description.S;
                const sentiment = await getSentiment(text);
                await saveSentimentResult(currency, title, sentiment);
            }
        });

        // Wait for all promises to complete
        await Promise.all(promises);
    } catch (error) {
        console.error('Error:', error);
        throw error;
    }
}
