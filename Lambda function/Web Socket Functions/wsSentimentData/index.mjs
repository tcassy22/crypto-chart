//Import external library with websocket functions
import { getSendDataPromises } from './websocket.mjs';

export const handler = async (event) => {
    try {
        const data = JSON.parse(event.body).data;
        
        //Extract domain, stage and client Id from event
        const domain = event.requestContext.domainName;
        const stage = event.requestContext.stage;
        const clientID = event.requestContext.connectionId;
        console.log("Domain: " + domain + " stage: " + stage);

        let sendDataPromises = await getSendDataPromises(data, domain, stage,clientID);

        //Execute promises
        await Promise.all(sendDataPromises);
    }
    catch(err){
        return { statusCode: 500, body: "Error: " + JSON.stringify(err) };
    }

    //Success
    return { statusCode: 200, body: "Data sent successfully." };
};
