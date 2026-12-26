// Axios will handle HTTP requests to web service
const axios = require('axios');
const Plotly = require('plotly');

// The ID of the student whose data you want to plot
let studentID = process.env.STUDENT_ID;

// URL where student data is available
let url = 'https://y2gtfx0jg3.execute-api.us-east-1.amazonaws.com/prod/';

// Authentication details for Plotly
// Set these as environment variables on the Lambda function
const PLOTLY_USERNAME = process.env.PLOTLY_USERNAME;
const PLOTLY_KEY = process.env.PLOTLY_KEY;

// Initialize Plotly with user details.
let plotly = Plotly(PLOTLY_USERNAME, PLOTLY_KEY);

async function handler(event) {
    try {
        // Get synthetic data
        let yValues = (await axios.get(url + studentID)).data.target;

        // Add basic X values for plot
        let xValues = [];
        for(let i=0; i<yValues.length; ++i){
            xValues.push(i);
        }

        // Call function to plot data
        let plotResult = await plotData(studentID, xValues, yValues);
        console.log("Plot for student '" + studentID + "' available at: " + plotResult.url);

        return {
            statusCode: 200,
            body: "Ok"
        };
    }
    catch (err) {
        console.log("ERROR: " + JSON.stringify(err));
        return {
            statusCode: 500,
            body: "Error plotting data for student ID: " + studentID
        };
    }
}

// Plots the specified data
async function plotData(studentID, xValues, yValues){
    // Data structure
    let studentData = {
        x: xValues,
        y: yValues,
        type: "scatter",
        mode: 'line',
        name: studentID,
        marker: {
            color: 'rgb(219, 64, 82)',
            size: 11
        }
    };
    let data = [studentData];

    // Layout of graph
    let layout = {
        title: "Synthetic Data for Student " + studentID,
        font: {
            size: 10
        },
        xaxis: {
            title: 'Time (hours)'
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

    // Wrap Plotly callback in a promise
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

module.exports.handler = handler;
