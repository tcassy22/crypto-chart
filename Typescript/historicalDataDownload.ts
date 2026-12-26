import axios, { AxiosResponse, AxiosError } from 'axios';
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { BatchWriteCommand, DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

// Initialize DynamoDB client
const client = new DynamoDBClient({ region: "us-east-1" });
const documentClient = DynamoDBDocumentClient.from(client);
require('dotenv').config(); // Load environment variables

// Define interface for interval data
interface IntervalData {
  time: number;
  priceUsd: number;
  date: string;
}

// Get CoinCap API key from environment variables
const apiKey: string | undefined = process.env.CoinCap_API_KEY;

// Define currencies, start date, end date, and interval duration
const currencies: string[] = ["bitcoin","ethereum","tether", "solana", "cardano"];
const startDate: Date = new Date('2022-01-01');
const endDate: Date = new Date('2024-01-01');
const intervalDuration: number = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds

// Function to fetch data from CoinCap API
const getData = async (
  currency: string,
  intervalStartDate: Date,
  intervalEndDate: Date,
): Promise<IntervalData[]> => {
  try {
    const params = {
      interval: 'd1',
      start: intervalStartDate.getTime(),
      end: intervalEndDate.getTime(),
    };

    const headers = {
      Authorization: `Bearer ${apiKey}`,
    };

    const response: AxiosResponse<{ data: IntervalData[] }> = await axios.get(
      `http://api.coincap.io/v2/assets/${currency}/history`,
      { params, headers }
    );

    return response.data.data;
  } catch (error) {
    const axiosError = error as AxiosError;

    throw new Error(
      `Error fetching data ${axiosError.message}`
    );
  }
};

// Function to store data in DynamoDB
const storeData = async (): Promise<void> => {
  const startTimestamp: number = startDate.getTime();
  const endTimestamp: number = endDate.getTime();
  const numberOfIntervals: number = Math.ceil((endTimestamp - startTimestamp) / intervalDuration);

  // Loop through each currency
  for (const currency of currencies) {
    let batchRequests: any[] = [];
    
    // Loop through each interval
    for (let i = 0; i < numberOfIntervals; i++) {
      const intervalStartDate: Date = new Date(startTimestamp + i * intervalDuration);
      const intervalEndDate: Date = new Date(Math.min(startTimestamp + (i + 1) * intervalDuration, endTimestamp));

      try {
        const intervalData: IntervalData[] = await getData(currency, intervalStartDate, intervalEndDate);

        // Prepare batch write requests
        for (const dataPoint of intervalData) {
          batchRequests.push({
            PutRequest: {
              Item: {
                "currency": currency,
                "date": dataPoint.date,
                "timestamp": dataPoint.time,
                "price": dataPoint.priceUsd
              }
            }
          });

          // Execute batch write if batch size reaches 25
          if (batchRequests.length === 25) {
            await executeBatchWrite(batchRequests);
            batchRequests = [];
          }
        }
      } catch (error) {
        const axiosError = error as AxiosError;
        console.error(axiosError.message);
      }
    }

    // Execute batch write for remaining requests
    if (batchRequests.length > 0) {
      await executeBatchWrite(batchRequests);
    }
  }
};

// Function to execute batch write operation
const executeBatchWrite = async (batchRequests: any[]): Promise<void> => {
  const command = new BatchWriteCommand({
    RequestItems: {
      "Cryptocurrency": batchRequests
    }
  });

  try {
    const response = await documentClient.send(command);
    console.log(response);
  } catch (err) {
    const errorObj = err as Error;
    console.error("ERROR uploading data:", errorObj.message);
    console.error("Error details:", JSON.stringify(err));
  }
};

storeData();
