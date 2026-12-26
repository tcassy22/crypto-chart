// Import functions for database
import { getConnectionIds, deleteConnectionId } from './database.mjs';

// Import API Gateway
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from "@aws-sdk/client-apigatewaymanagementapi";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { QueryCommand, DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// Initialize DynamoDB client
const client = new DynamoDBClient({});
const documentClient = DynamoDBDocumentClient.from(client);

// Function to retrieve cryptocurrency data and send it to clients
export async function getSendDataPromises(coin, domain, stage, clientID) {
    // Get connection IDs of clients
    let clientIdArray = await getConnectionIds();
    console.log("\nClient IDs:\n" + JSON.stringify(clientIdArray));
    console.log("domainName: " + domain + "; stage: " + stage + "ClientID " + clientID);

    // Create API Gateway management class
    const callbackUrl = `https://${domain}/${stage}`;
    const apiGwClient = new ApiGatewayManagementApiClient({ endpoint: callbackUrl });

    // Function to query cryptocurrency data from DynamoDB
    const getCryptoData = async () => {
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

    // Function to query price prediction data from DynamoDB
    const getPricePredData = async () => {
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

    // Array to hold promises for sending data to clients
    let dataPromiseArray = clientIdArray.map(async item => {
        // Extract connection ID
        const connId = item.ConnectionId;
        if (connId === clientID){
            try {
                console.log("Retrieving cryptocurrency data and sending to: " + connId);

                // Retrieve cryptocurrency and price prediction data
                const cryptoData = await getCryptoData();
                const pricePredData = await getPricePredData();

                // Combine data
                const combinedData = {
                    cryptocurrency: cryptoData,
                    pricePred: pricePredData
                };

                // Prepare command to post data to connection
                const postToConnectionCommand = new PostToConnectionCommand({
                    ConnectionId: connId,
                    Data: JSON.stringify(combinedData) 
                });

                // Send data to client
                await apiGwClient.send(postToConnectionCommand);
                console.log("Data sent to: " + connId);
            } catch (err) {
                console.log("Failed to send data to: " + connId);
                console.log("Error: " + JSON.stringify(err));
    
                // Delete connection ID from database if needed
                if (err.statusCode === 410) {
                    try {
                        await deleteConnectionId(connId);
                    } catch (err) {
                        console.log("ERROR deleting connectionId: " + JSON.stringify(err));
                        throw err;
                    }
                } else {
                    console.log("UNKNOWN ERROR: " + JSON.stringify(err));
                    throw err;
                }
            } 
        }
        
    });

    return dataPromiseArray;
}
