// Import AWS SageMaker
import { SageMakerRuntimeClient, InvokeEndpointCommand } from "@aws-sdk/client-sagemaker-runtime";
// Import Plotly
import Plotly from 'plotly';
import axios from 'axios';
// Create SageMakerRuntimeClient
const client = new SageMakerRuntimeClient({});

const studentID = process.env.STUDENT_ID;

const url = 'https://y2gtfx0jg3.execute-api.us-east-1.amazonaws.com/prod/';

const PLOTLY_USERNAME = process.env.PLOTLY_USERNAME;
const PLOTLY_KEY = process.env.PLOTLY_KEY;

// Initialize Plotly with user details.
let plotly = Plotly(PLOTLY_USERNAME, PLOTLY_KEY);

export async function handler(event) {
    try {
        let historicalData = (await axios.get(url + studentID)).data.target;

     
        let { mean, quantiles } = await getPredictedData();

        let plotResult = await plotData(studentID, historicalData, mean, quantiles);
        console.log(plotResult.url);

        return {
            statusCode: 200,
            body: "Ok"
        };
    }
    catch (err) {
        console.log("ERROR: " + JSON.stringify(err));
        return {
            statusCode: 500,
            body: "Error plotting data: " + studentID
        };
    }
}

async function getPredictedData() {

    const endpointData = {
        "instances": [
            {
                "start": "2024-03-08 13:00:00",
                "target":[180.03889213424927,  173.0400557072392, 172.19421337441602, 176.49466471938118,
  185.92840145891202, 182.34881320710676, 193.64606326991145, 194.62774485934688,
  192.66475975490374, 201.04872915614357,  201.9409484743136, 209.81559668638175,
  203.07575754601544, 200.89059893556365, 200.21949377267197,  214.1363721113813,
  211.90279534856438, 216.07510055974143, 201.60087419828525, 195.31043849297038,
   189.8560857574834, 188.10451187638313,  201.3368550550135,  193.2870273976239,
  195.93232761052556, 193.41456159836875, 178.96384534410242, 188.11305598853207,
   195.8018075150802,  190.2627349536929, 197.69619830755326, 193.65531961134607,
  206.34662685414847, 197.55377964053963, 207.47298101040374, 208.33584247108632,
  213.55651579596312,  218.7645238714721,  212.4573846335158, 222.12686474366288,
  214.40215360536004, 208.54606000312754, 204.23751295949532, 198.70815436301876,
  211.46904681894512,  202.1767416300625, 200.22602116168605,  205.1067400142554,
  200.93014953029112, 204.66922111180656, 192.17772721296248, 200.09273586248156,
  197.26599155085742, 200.81175232392494, 203.21190755288703, 210.02412094447223,
   203.1046471730996, 219.04377982066387, 219.67645595179022, 216.21277041397934,
  222.87362831844186,  216.5631064795455, 228.91105239597715, 213.05823767893983,
  220.01916905831362,  231.5087105591919, 221.11026068876143, 210.59384634490996,
   203.2042549048083, 202.93264665725638, 214.37557181161534,  213.4944061217168,
  195.62192919443766,  207.0894701646326, 207.60356848328053, 212.97326408250177,
  199.75279705178184, 207.85505009688393, 200.73691612332246, 220.86530522281987,
  226.76486174038052, 221.35957448591165,  226.8706015998409,  218.8667255056171,
  222.11856211935785, 241.10399801434698, 231.82742342801336, 238.01548708157878,
  226.58648495511505, 230.77510144336435,  216.7602695662159,   219.691165793166,
  215.91689988289423,  228.8021066844902,  217.4544486968868,  207.7337362768288,
    205.199087764214,  201.8420559510904, 208.02469779137522, 209.25950048849634]
            }
        ],
        "configuration": {
            "num_samples": 50,
            "output_types": ["mean", "quantiles", "samples"],
            "quantiles": ["0.1", "0.9"]
        }
    };

    try {
        const command = new InvokeEndpointCommand({
            EndpointName: "SyntheticEndpoint3",
            Body: JSON.stringify(endpointData),
            ContentType: "application/json",
            Accept: "application/json"
        });
        const response = await client.send(command);

        let predictions = JSON.parse(Buffer.from(response.Body).toString('utf8'));

        let mean = predictions.predictions[0].mean;
        let quantiles = predictions.predictions[0].quantiles;

        return { mean, quantiles };
    } catch (error) {
        console.error("Error:", error);
        return { mean: [], quantiles: [] };
    }
}

async function plotData(studentID, historicalData, mean, quantiles) {
    let historicalTrace = {
        x: [...Array(historicalData.length).keys()],
        y: historicalData,
        type: 'scatter',
        mode: 'lines',
        name: 'Historical Data',
         marker: {
            size: 10
        }
        
    };

    let meanTrace = {
        x: [...Array(mean.length).keys()].map(x => x + historicalData.length),
        y: mean,
        type: 'scatter',
        mode: 'lines',
        name: 'Mean Prediction'
    };

    let quantileTraces = [];
    for (let q in quantiles) {
        let quantileTrace = {
            x: [...Array(quantiles[q].length).keys()].map(x => x + historicalData.length),
            y: quantiles[q],
            type: 'scatter',
            mode: 'lines',
            name: `Quantile ${q}`,
        };
        quantileTraces.push(quantileTrace);
    }

    let data = [historicalTrace, meanTrace, ...quantileTraces];

    let layout = {
        title: 'Synthetic Data Prediction',
        font: {
            size: 11
        },
        xaxis: {
            title: 'Time(hours)'
        },
        yaxis: {
            title: 'Value'
        }
    };
    let graphOptions = {
        layout: layout,
        filename: "date-axes",
        fileopt: "overwrite"
    };

    return new Promise((resolve, reject)=> {
        plotly.plot(data, graphOptions, function (err, msg) {
            if (err)
                reject(err);
            else {
                resolve(msg);
            }
        });
    });
}
