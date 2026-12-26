import { SageMakerRuntimeClient, InvokeEndpointCommand } from "@aws-sdk/client-sagemaker-runtime";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { PutCommand, DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from "@aws-sdk/client-apigatewaymanagementapi";
import { QueryCommand } from "@aws-sdk/lib-dynamodb";

// Import functions for database
import { getConnectionIds, deleteConnectionId } from './database.mjs';

// Initialize SageMaker and DynamoDB clients
const sageMakerClient = new SageMakerRuntimeClient({ region: "us-east-1" });
const client = new DynamoDBClient({ region: "us-east-1" });
const documentClient = DynamoDBDocumentClient.from(client);

// SageMaker endpoints for each cryptocurrency
let bitcoinEndpoint = "bitcoinEndpoint";
let ethereumEndpoint = "ethereumEndpoint";
let tetherEndpoint = "tetherEndpoint";
let solanaEndpoint = "solanaEndpoint";
let cardanoEndpoint = "cardanoEndpoint";

// Arrays to hold cryptocurrency values and dates
let bitcoinVal = [];
let ethereumVal = [];
let tetherVal = [];
let solanaVal = [];
let cardanoVal = [];
let dateArr = [];

// Define API Gateway domain and stage
let domain = '4cvvk23sp4.execute-api.us-east-1.amazonaws.com';
let stage = 'prod';
// Create API Gateway management client
const callbackUrl = `https://${domain}/${stage}`;
const apiGwClient = new ApiGatewayManagementApiClient({ endpoint: callbackUrl });

// Main handler function for processing events
export async function handler(event) {
    const currencies = ["bitcoin", "ethereum", "tether", "solana", "cardano"];
    const currencyEndpoints = {
        bitcoin: bitcoinEndpoint,
        ethereum: ethereumEndpoint,
        tether: tetherEndpoint,
        solana: solanaEndpoint,
        cardano: cardanoEndpoint
    };

    try {
        await processData(event);
        dateArr = [...new Set(dateArr)]; // Remove duplicates and sort dates
        dateArr.sort((a, b) => new Date(a) - new Date(b));
        const startDateIndex = Math.max(0, dateArr.length - 100); 
        const startDate = formatDate(dateArr[startDateIndex]); // Format start date
        
        // Loop through each currency, fetch predictions, update tables, and send data to clients
        for (const currency of currencies) {
            const currencyData = getCurrencyData(currency);
            const endpoint = currencyEndpoints[currency];

            if (currencyData.length != 0){
                const predictions = await fetchPredictions(startDate, currencyData, endpoint);
                await addToTable(predictions, currency);
                await sendDataToClient(currency);
            }
        }
    } catch (err) {
        console.error("Error in handler:", err);
        return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
    }
}

// Function to process and update data arrays based on event records
async function processData(event) {
    for (let record of event.Records) {
        if (record.eventName === "INSERT") {
            const currency = record.dynamodb.NewImage.currency.S;
            const price = record.dynamodb.NewImage.price.S;
            const date = record.dynamodb.NewImage.date.S;
            switch (currency) {
                case 'bitcoin':
                    bitcoinVal.push(price);
                    break;
                case 'ethereum':
                    ethereumVal.push(price);
                    break;
                case 'tether':
                    tetherVal.push(price);
                    break;
                case 'solana':
                    solanaVal.push(price);
                    break;
                case 'cardano':
                    cardanoVal.push(price);
                    break;
                default:
                    break;
            }
            dateArr.push(date);
        }
    }
}

// Function to fetch predictions from SageMaker for a specific currency
async function fetchPredictions(startDate, currencyData, currencyEndpoint) {
    const endpointData = {
        "instances": [{ "start": startDate, "target": currencyData }],
        "configuration": { "num_samples": 50, "output_types": ["mean"] }
    };

    const sagemakerCommand = new InvokeEndpointCommand({
        EndpointName: currencyEndpoint,
        Body: JSON.stringify(endpointData),
        ContentType: "application/json",
        Accept: "application/json"
    });

    const sagemakerResponse = await sageMakerClient.send(sagemakerCommand);
    return JSON.parse(Buffer.from(sagemakerResponse.Body).toString('utf8'));
}

// Function to add predictions to DynamoDB table for a single currency
async function addToTable(predictions, currency) {
    const values = predictions.predictions[0].mean;

    const item = {
    "currency": currency,
    "prices": values
    };

    const command = new PutCommand({
        TableName: 'PricePrediction',
        Item: item
    });
    
    try {
        await documentClient.send(command);
        console.log(`${currency} prediction added to table.`);
    } catch (err) {
        console.error("Error adding prediction to table:", JSON.stringify(err));
    }
    
    
}

// Function to get the last 100 data points for a currency
function getCurrencyData(currency) {
    switch (currency) {
        case 'bitcoin': return bitcoinVal.slice(-100);
        case 'ethereum': return ethereumVal.slice(-100);
        case 'tether': return tetherVal.slice(-100);
        case 'solana': return solanaVal.slice(-100);
        case 'cardano': return cardanoVal.slice(-100);
    }
}


// Function to format date string
function formatDate(dateString) {
    const date = new Date(dateString);
    date.setHours(date.getHours() - 4);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

// Function to send data to all connected clients
async function sendDataToClient(currency) {
    // Retrieve all active connection IDs from the database
    let clientIdArray = await getConnectionIds();
    
    // Map over each connection ID and send data to the corresponding client
    let dataPromiseArray = clientIdArray.map(async item => {
        const connId = item.ConnectionId; // Extract connection ID
        try {
            // Fetch cryptocurrency data and price prediction data from the database
            const cryptoData = await getCryptoData(currency);
            const pricePredData = await getPricePredData(currency);
            // Combine the fetched data into a single object
            const combinedData = { currency, cryptocurrency: cryptoData, pricePred: pricePredData };
            // Send the combined data to the client through the WebSocket connection
            const postToConnectionCommand = new PostToConnectionCommand({ ConnectionId: connId, Data: JSON.stringify(combinedData) });
            
            await apiGwClient.send(postToConnectionCommand);
            console.log("Data sent to: " + connId); // Log success message
        } catch (err) {
            console.log("Failed to send data to: " + connId); // Log failure message
            console.error("Error: " + JSON.stringify(err)); // Log error details
            if (err.statusCode === 410) { // If error code indicates the connection is gone
                try {
                    // Attempt to delete the stale connection ID from the database
                    await deleteConnectionId(connId);
                } catch (err) {
                    console.error("ERROR deleting connectionId: " + JSON.stringify(err)); // Log error if deletion fails
                    throw err; // Re-throw the error to handle it further up the call stack
                }
            } else {
                throw err; // Re-throw other errors for further handling
            }
        }
    });
    
    // Wait for all data sending promises to resolve
    await Promise.all(dataPromiseArray);
}

// Method to query historical data 
const getCryptoData = async (coin) => {
    const queryParams = {
        TableName: "Cryptocurrency",
        KeyConditionExpression: "currency = :curr",
        ExpressionAttributeValues: {
            ":curr": coin
        }
    };
    
    const queryCommand = new QueryCommand(queryParams);
    let result = await documentClient.send(queryCommand);
    return result.Items;
};

// Method to query price prediction data 
const getPricePredData = async (coin) => {
    const queryParams = {
        TableName: "PricePrediction",
        KeyConditionExpression: "currency = :curr",
        ExpressionAttributeValues: {
            ":curr": coin
        }
    };
    
    const queryCommand = new QueryCommand(queryParams);
    let result = await documentClient.send(queryCommand);
    return result.Items;
};