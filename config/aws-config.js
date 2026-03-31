require('dotenv').config();
const {DynamoDBClient} = require('@aws-sdk/client-dynamodb');
const {S3Client} = require('@aws-sdk/client-s3')
const {DynamoDBDocument} = require('@aws-sdk/lib-dynamodb')


const awsConfig ={
    region : process.env.AWS_REGION || 'us-east-1',
    credentials :{
        accessKeyId : process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey : process.env.AWS_SECRET_ACCESS_KEY
    }
}

//ket noi s3    
const s3Client = new S3Client(awsConfig)

// ket noi dynamodb
const dynamoDbClient =  DynamoDBDocument.from(
    new DynamoDBClient(awsConfig)
)


module.exports = {
    s3Client,
    dynamoDbClient
}