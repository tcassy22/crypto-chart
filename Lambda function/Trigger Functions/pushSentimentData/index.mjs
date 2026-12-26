import { getConnectionIds, deleteConnectionId } from './database.mjs';
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from "@aws-sdk/client-apigatewaymanagementapi";

// Define API Gateway domain and stage
let domain = 'fx6lluikxe.execute-api.us-east-1.amazonaws.com';
let stage = 'prod';

// Lambda function handler
export async function handler(event, context) {
    // Create API Gateway management client
    const callbackUrl = `https://${domain}/${stage}`;
    const apiGwClient = new ApiGatewayManagementApiClient({ endpoint: callbackUrl });

    try {
        // Retrieve client IDs
        let clientIdArray = await getConnectionIds();
        
        // Add data from event records
        let newData = await addData(event.Records);
        let dataToSend = JSON.stringify(newData);

        // Prepare data to send to clients
        let dataPromiseArray = clientIdArray.map(async item => {
            const connId = item.ConnectionId;
            try {
                console.log("Retrieving sentiment data and sending to: " + connId);

                // Prepare and send data to each client connection
                const postToConnectionCommand = new PostToConnectionCommand({
                    ConnectionId: connId,
                    Data: dataToSend
                });

                await apiGwClient.send(postToConnectionCommand);
                console.log("Data sent to: " + connId);
            } catch (err) {
                console.log("Failed to send data to: " + connId);
                console.log("Error: " + JSON.stringify(err));

                // Handle errors and delete connection ID if needed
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
        });

        // Wait for all data promises to complete
        await Promise.all(dataPromiseArray);

        console.log("All inserts completed.");
    } catch (error) {
        console.error("Error:", error);
    }
}

// Function to extract and format data from event records
async function addData(records) {
    let newRecords = [];
    for (let record of records) {
        if (record.eventName === "INSERT") {
            const currency = record.dynamodb.NewImage.currency.S;
            const sentiment = record.dynamodb.NewImage.sentiment.S;
            const newData = { "currency": currency, "sentiment": sentiment };
            newRecords.push(newData);
        }
    }
    return newRecords;
}
