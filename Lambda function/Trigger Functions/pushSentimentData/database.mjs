import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";

// Initialize DynamoDB client
const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

// Function to get all connection IDs from WebSocketClients table
export async function getConnectionIds() {
    const scanCommand = new ScanCommand({
        TableName: "WebSocketClients"
    });
    
    // Send scan command and return response items
    const response  = await docClient.send(scanCommand);
    return response.Items;
}

// Function to delete a connection ID from WebSocketClients table
export async function deleteConnectionId(connectionId){
    console.log("Deleting connection Id: " + connectionId);

    // Create delete command
    const deleteCommand = new DeleteCommand ({
        TableName: "WebSocketClients",
        Key: {
            ConnectionId: connectionId
        }
    });

    // Send delete command
    return docClient.send(deleteCommand);
}
