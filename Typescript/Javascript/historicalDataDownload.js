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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const axios_1 = __importDefault(require("axios"));
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
// Initialize DynamoDB client
const client = new client_dynamodb_1.DynamoDBClient({ region: "us-east-1" });
const documentClient = lib_dynamodb_1.DynamoDBDocumentClient.from(client);
require('dotenv').config(); // Load environment variables
// Get CoinCap API key from environment variables
const apiKey = process.env.CoinCap_API_KEY;
// Define currencies, start date, end date, and interval duration
const currencies = ["bitcoin", "ethereum", "tether", "solana", "cardano"];
const startDate = new Date('2022-01-01');
const endDate = new Date('2024-01-01');
const intervalDuration = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds
// Function to fetch data from CoinCap API
const getData = (currency, intervalStartDate, intervalEndDate) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const params = {
            interval: 'd1',
            start: intervalStartDate.getTime(),
            end: intervalEndDate.getTime(),
        };
        const headers = {
            Authorization: `Bearer ${apiKey}`,
        };
        const response = yield axios_1.default.get(`http://api.coincap.io/v2/assets/${currency}/history`, { params, headers });
        return response.data.data;
    }
    catch (error) {
        const axiosError = error;
        throw new Error(`Error fetching data ${axiosError.message}`);
    }
});
// Function to store data in DynamoDB
const storeData = () => __awaiter(void 0, void 0, void 0, function* () {
    const startTimestamp = startDate.getTime();
    const endTimestamp = endDate.getTime();
    const numberOfIntervals = Math.ceil((endTimestamp - startTimestamp) / intervalDuration);
    // Loop through each currency
    for (const currency of currencies) {
        let batchRequests = [];
        // Loop through each interval
        for (let i = 0; i < numberOfIntervals; i++) {
            const intervalStartDate = new Date(startTimestamp + i * intervalDuration);
            const intervalEndDate = new Date(Math.min(startTimestamp + (i + 1) * intervalDuration, endTimestamp));
            try {
                const intervalData = yield getData(currency, intervalStartDate, intervalEndDate);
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
                        yield executeBatchWrite(batchRequests);
                        batchRequests = [];
                    }
                }
            }
            catch (error) {
                const axiosError = error;
                console.error(axiosError.message);
            }
        }
        // Execute batch write for remaining requests
        if (batchRequests.length > 0) {
            yield executeBatchWrite(batchRequests);
        }
    }
});
// Function to execute batch write operation
const executeBatchWrite = (batchRequests) => __awaiter(void 0, void 0, void 0, function* () {
    const command = new lib_dynamodb_1.BatchWriteCommand({
        RequestItems: {
            "Cryptocurrency": batchRequests
        }
    });
    try {
        const response = yield documentClient.send(command);
        console.log(response);
    }
    catch (err) {
        const errorObj = err;
        console.error("ERROR uploading data:", errorObj.message);
        console.error("Error details:", JSON.stringify(err));
    }
});
storeData();
//# sourceMappingURL=historicalDataDownload.js.map